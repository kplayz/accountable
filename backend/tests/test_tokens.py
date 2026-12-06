"""Supabase's tokens, checked against key sets the tests make (3.12, Risk 12).

Nothing here reaches the network: Supabase's key set comes from a stubbed fetch.
"""

import base64
import io
import json
import urllib.error
import urllib.request
import uuid
from collections.abc import Iterator
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from fastapi.testclient import TestClient
from jwt.algorithms import ECAlgorithm, RSAAlgorithm

from backend import settings
from backend.auth import KeysUnavailable, NotSignedIn, SupabaseKeys, check_token
from backend.main import create_app
from backend.tests.conftest import local_client, ok

PROJECT = "https://project-ref.supabase.co"
KEY_SET_URL = f"{PROJECT}/auth/v1/.well-known/jwks.json"
PERSON_ID = "6f1d2c3b-4a59-4e8f-9b7a-0c1d2e3f4a5b"
# A shared secret, as a legacy Supabase project signs with, made up for the test.
SECRET = "a-made-up-shared-secret-of-32-bytes!"
SECRET_JWK = base64.urlsafe_b64encode(SECRET.encode()).rstrip(b"=").decode()


@dataclass
class SigningKey:
    kid: str
    algorithm: str
    private: Any

    def public_jwk(self) -> dict[str, Any]:
        """The key as Supabase publishes it."""
        maker = ECAlgorithm if self.algorithm == "ES256" else RSAAlgorithm
        jwk = maker.to_jwk(self.private.public_key(), as_dict=True)
        return {**jwk, "kid": self.kid, "alg": self.algorithm, "key_ops": ["verify"], "ext": True}

    def token(self, without: tuple[str, ...] = (), **changes: Any) -> str:
        """An access token like Supabase's for a signed-in person, with `changes`, and leaving
        out the claims named in `without`."""
        now = datetime.now(UTC)
        claims = {
            "iss": f"{PROJECT}/auth/v1",
            "aud": "authenticated",
            "exp": now + timedelta(hours=1),
            "iat": now,
            "sub": PERSON_ID,
            "email": "alex@example.com",
            "phone": "",
            "app_metadata": {"provider": "email", "providers": ["email"]},
            "user_metadata": {"display_name": "Alex Moreno", "email_verified": True},
            "role": "authenticated",
            "aal": "aal1",
            "amr": [{"method": "password", "timestamp": int(now.timestamp())}],
            "session_id": str(uuid.uuid4()),
            "is_anonymous": False,
            **changes,
        }
        for name in without:
            del claims[name]
        return jwt.encode(claims, self.private, algorithm=self.algorithm, headers={"kid": self.kid})


def es256_key() -> SigningKey:
    return SigningKey(str(uuid.uuid4()), "ES256", ec.generate_private_key(ec.SECP256R1()))


@pytest.fixture(scope="module")
def rs256_key() -> SigningKey:
    # Made once: an RSA key takes far longer to make than a P-256 one (Q11).
    return SigningKey(str(uuid.uuid4()), "RS256", rsa.generate_private_key(65537, 2048))


@dataclass
class Supabase:
    """Supabase's key set endpoint, as the stubbed fetch serves it."""

    keys: list[dict[str, Any]] = field(default_factory=list)
    fetched: list[str] = field(default_factory=list)
    reachable: bool = True

    def publish(self, *keys: SigningKey) -> None:
        self.keys = [key.public_jwk() for key in keys]

    def urlopen(self, request: urllib.request.Request, timeout: float) -> io.BytesIO:
        self.fetched.append(request.full_url)
        if not self.reachable:
            raise urllib.error.URLError("No internet connection")
        return io.BytesIO(json.dumps({"keys": self.keys}).encode())


@pytest.fixture
def supabase(monkeypatch: pytest.MonkeyPatch) -> Supabase:
    stub = Supabase()
    monkeypatch.setattr(urllib.request, "urlopen", stub.urlopen)
    return stub


class Clock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now


@pytest.fixture
def clock() -> Clock:
    return Clock()


@pytest.fixture
def keys(supabase: Supabase, clock: Clock) -> SupabaseKeys:
    return SupabaseKeys(PROJECT, clock=clock)


@pytest.fixture
def supabase_app(engine, supabase: Supabase) -> Iterator[TestClient]:
    """The Supabase setup's sign-in, on the test's own SQLite database."""
    setup = replace(
        settings.local(),
        sign_in="supabase",
        supabase_url=PROJECT,
        publishable_key="sb_publishable_test",
    )
    app = create_app(setup)
    with local_client(app) as c:
        yield c
    app.state.engine.dispose()


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.parametrize("algorithm", ["ES256", "RS256"])
def test_a_supabase_token_signs_in_with_either_kind_of_key(
    supabase, supabase_app, rs256_key, algorithm
):
    key = es256_key() if algorithm == "ES256" else rs256_key
    supabase.publish(key)
    me = ok(supabase_app.get("/api/me", headers=bearer(key.token())))
    assert (me["id"], me["name"], me["email"]) == (PERSON_ID, "Alex Moreno", "alex@example.com")
    assert supabase.fetched == [KEY_SET_URL]


def test_the_keys_are_fetched_once_and_kept(supabase, supabase_app):
    key = es256_key()
    supabase.publish(key)
    for _ in range(3):
        ok(supabase_app.get("/api/me", headers=bearer(key.token())))
    assert supabase.fetched == [KEY_SET_URL]


def test_a_key_the_backend_doesnt_have_yet_makes_it_fetch_the_keys_again(supabase, keys, clock):
    current, standby = es256_key(), es256_key()
    supabase.publish(current)
    assert check_token(current.token(), keys).id == PERSON_ID

    # A minute later, before the kept keys are old, Supabase starts signing with a new key.
    clock.now += 60
    supabase.publish(current, standby)
    assert check_token(standby.token(), keys).id == PERSON_ID
    assert check_token(current.token(), keys).id == PERSON_ID
    assert len(supabase.fetched) == 2


def test_a_key_that_isnt_there_at_all_doesnt_fetch_the_keys_again_within_30_seconds(
    supabase, keys, clock
):
    """Risk 12: made-up key ids can't make the backend fetch on every request."""
    supabase.publish(es256_key())
    for seconds in (0, 10, 29):
        clock.now = 1000 + seconds
        with pytest.raises(NotSignedIn):
            check_token(es256_key().token(), keys)
    assert len(supabase.fetched) == 1

    clock.now = 1030
    with pytest.raises(NotSignedIn):
        check_token(es256_key().token(), keys)
    assert len(supabase.fetched) == 2


def test_kept_keys_are_fetched_again_once_they_are_10_minutes_old(supabase, keys, clock):
    key = es256_key()
    supabase.publish(key)
    check_token(key.token(), keys)
    clock.now += 599
    check_token(key.token(), keys)
    assert len(supabase.fetched) == 1

    clock.now += 1
    check_token(key.token(), keys)
    check_token(key.token(), keys)
    assert len(supabase.fetched) == 2


def test_a_key_revoked_in_supabase_stops_working_within_10_minutes(supabase, keys, clock):
    revoked, current = es256_key(), es256_key()
    supabase.publish(revoked, current)
    assert check_token(revoked.token(), keys).id == PERSON_ID

    supabase.publish(current)
    clock.now += 600
    with pytest.raises(NotSignedIn):
        check_token(revoked.token(), keys)
    assert check_token(current.token(), keys).id == PERSON_ID


def test_a_refresh_that_fails_keeps_the_old_keys_and_tries_again_after_30_seconds(
    supabase, keys, clock
):
    """A short outage at Supabase mustn't sign the whole team out."""
    revoked, current = es256_key(), es256_key()
    supabase.publish(revoked, current)
    check_token(current.token(), keys)

    supabase.reachable = False
    clock.now += 600
    assert check_token(revoked.token(), keys).id == PERSON_ID
    clock.now += 29
    assert check_token(revoked.token(), keys).id == PERSON_ID
    assert len(supabase.fetched) == 2

    supabase.reachable = True
    supabase.publish(current)
    clock.now += 1
    with pytest.raises(NotSignedIn):
        check_token(revoked.token(), keys)
    assert check_token(current.token(), keys).id == PERSON_ID
    assert len(supabase.fetched) == 3


def test_only_the_projects_own_issuer_counts(supabase, keys):
    key = es256_key()
    supabase.publish(key)
    for issuer in (
        "https://another-ref.supabase.co/auth/v1",
        PROJECT,
        "accountable-local-stand-in",
    ):
        with pytest.raises(NotSignedIn):
            check_token(key.token(iss=issuer), keys)
    with pytest.raises(NotSignedIn):
        check_token(key.token(without=("iss",)), keys)


def test_a_token_needs_is_anonymous_false(supabase, keys):
    """Supabase always sends `is_anonymous`. An anonymous sign-in, or a token without the claim,
    doesn't count."""
    key = es256_key()
    supabase.publish(key)
    for token in (
        key.token(is_anonymous=True),
        key.token(is_anonymous="false"),
        key.token(without=("is_anonymous",)),
    ):
        with pytest.raises(NotSignedIn):
            check_token(token, keys)


def test_a_token_needs_a_person_and_their_email(supabase, keys):
    key = es256_key()
    supabase.publish(key)
    for token in (
        key.token(sub=""),
        key.token(email=""),
        key.token(without=("sub",)),
        key.token(without=("email",)),
    ):
        with pytest.raises(NotSignedIn):
            check_token(token, keys)


def test_a_shared_secret_or_an_unsigned_token_never_counts(supabase, keys):
    """Only ES256 and RS256 keys count, so a token can't pick a weaker algorithm (3.12)."""
    key = es256_key()
    secret = {"kty": "oct", "kid": "shared", "alg": "HS256", "k": SECRET_JWK}
    supabase.keys = [key.public_jwk(), secret, {"kty": "unknown", "kid": "odd"}]
    claims = jwt.decode(key.token(), options={"verify_signature": False})
    for token in (
        jwt.encode(claims, SECRET, algorithm="HS256", headers={"kid": "shared"}),
        jwt.encode(claims, "", algorithm="none", headers={"kid": key.kid}),
    ):
        with pytest.raises(NotSignedIn):
            check_token(token, keys)
    with pytest.raises(NotSignedIn):
        check_token("not.a.token", keys)


def test_the_name_is_the_display_name_and_none_without_one(supabase, keys):
    key = es256_key()
    supabase.publish(key)
    named = check_token(key.token(), keys)
    assert (named.name, named.display_name) == ("Alex Moreno", "Alex Moreno")
    for metadata in ({}, {"display_name": "  "}, {"name": "Alex"}, None):
        person = check_token(key.token(user_metadata=metadata), keys)
        assert (person.name, person.display_name) == ("alex@example.com", None)


def test_keys_that_cant_be_fetched_get_503_not_a_sign_out(supabase, supabase_app):
    """A 401 would end the sign-in in the browser, when it's Supabase that can't be reached."""
    supabase.reachable = False
    for _ in range(2):
        response = supabase_app.get("/api/me", headers=bearer(es256_key().token()))
        assert (response.status_code, response.json()) == (
            503,
            {"detail": "Couldn't check your sign-in. Try again in a moment."},
        )
    assert supabase.fetched == [KEY_SET_URL]


def test_once_supabase_answers_again_the_keys_are_fetched(supabase, keys, clock):
    key = es256_key()
    supabase.publish(key)
    supabase.reachable = False
    with pytest.raises(KeysUnavailable):
        check_token(key.token(), keys)

    supabase.reachable = True
    clock.now += 30
    assert check_token(key.token(), keys).id == PERSON_ID


@pytest.mark.parametrize("answer", [b"<html>Paused</html>", b'{"keys": "none"}', b"[]"])
def test_an_answer_that_isnt_a_key_set_counts_as_unreachable(supabase, keys, monkeypatch, answer):
    monkeypatch.setattr(urllib.request, "urlopen", lambda request, timeout: io.BytesIO(answer))
    with pytest.raises(KeysUnavailable):
        check_token(es256_key().token(), keys)
