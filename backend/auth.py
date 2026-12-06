"""Who is making a request: checking sign-in tokens, and the signed-in person (3.12, Q9).

There are two kinds of token, checked the same way: Supabase's, signed with the project's keys,
and the local stand-in's, signed with a key made on this computer.
"""

import http.client
import json
import os
import threading
import time
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Annotated, Any, Protocol

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from jwt.algorithms import ECAlgorithm
from sqlalchemy import Connection, Engine, insert, select, update
from starlette.concurrency import run_in_threadpool

from backend import db
from backend.db import people
from backend.settings import Setup

SIGN_IN_TO_CONTINUE = "Sign in to continue."
KEYS_UNAVAILABLE = "Couldn't check your sign-in. Try again in a moment."

AUDIENCE = "authenticated"
# Supabase signs with ES256 or RS256 keys (3.12). Never a shared secret, and never "none".
ALGORITHMS = ("ES256", "RS256")
# Supabase's clock and this computer's can differ by a moment, and a token issued "in the future"
# would otherwise be refused just after signing in.
LEEWAY = timedelta(seconds=30)

# The routes that need no sign-in (Q9, 3.4).
OPEN_ROUTES = frozenset({"/api/health", "/api/sign-in-settings"})
LOCAL_SIGN_IN = "/api/local/sign-in"

# Risk 12: a token naming a key that isn't there fetches the keys again at most this often.
REFETCH_SECONDS = 30
# Kept keys are fetched again once they're this old, so a key revoked in Supabase stops working.
KEYS_MAX_AGE_SECONDS = 600
FETCH_TIMEOUT_SECONDS = 5

STAND_IN_ISSUER = "accountable-local-stand-in"
STAND_IN_KEY_FILE = "stand-in-key.pem"
STAND_IN_LIFETIME = timedelta(days=30)


@dataclass(frozen=True)
class SignedIn:
    """The person whose token made the request.

    `name` is what records show: the display name, or the email when there's none (R26).
    `display_name` is the display name alone, for whoever needs to tell "no name" apart.
    """

    id: str
    name: str
    email: str
    display_name: str | None = None

    @classmethod
    def of(cls, id: str, email: str, display_name: str | None) -> "SignedIn":
        return cls(id=id, name=display_name or email, email=email, display_name=display_name)


class NotSignedIn(Exception):
    """The request has no valid token."""


class KeysUnavailable(Exception):
    """Supabase's keys couldn't be fetched, so no token can be checked."""


class Issuer(Protocol):
    """Who signs a kind of token: their name in the token's `iss`, and their public keys."""

    name: str

    def key_for(self, kid: str | None) -> jwt.PyJWK | None: ...


class SupabaseKeys:
    """Supabase's public keys for the project, fetched when first needed and kept (3.12).

    They're fetched again on the first check after they turn 10 minutes old, so a key revoked in
    Supabase stops working within 10 minutes. A token naming a key that isn't there also fetches
    them again. Either way, at most once every 30 seconds, so made-up key ids can't make the
    backend fetch on every request (Risk 12). A fetch that fails keeps the keys already fetched,
    so a short outage at Supabase doesn't sign everyone out.
    """

    def __init__(self, supabase_url: str, clock: Callable[[], float] = time.monotonic) -> None:
        self.name = f"{supabase_url}/auth/v1"
        self.url = f"{self.name}/.well-known/jwks.json"
        self._clock = clock
        self._keys: dict[str, jwt.PyJWK] = {}
        self._fetched_at: float | None = None
        self._tried_at: float | None = None
        self._last_fetch_failed = False
        self._lock = threading.Lock()

    def key_for(self, kid: str | None) -> jwt.PyJWK | None:
        with self._lock:
            if (kid not in self._keys or self._are_old()) and self._may_fetch():
                self._fetch()
            if kid in self._keys:
                return self._keys[kid]
            if self._last_fetch_failed:
                raise KeysUnavailable
            return None

    def _are_old(self) -> bool:
        return (
            self._fetched_at is not None
            and self._clock() - self._fetched_at >= KEYS_MAX_AGE_SECONDS
        )

    def _may_fetch(self) -> bool:
        return self._tried_at is None or self._clock() - self._tried_at >= REFETCH_SECONDS

    def _fetch(self) -> None:
        self._tried_at = self._clock()
        try:
            request = urllib.request.Request(self.url, headers={"User-Agent": "Accountable"})
            with urllib.request.urlopen(request, timeout=FETCH_TIMEOUT_SECONDS) as response:
                self._keys = usable_keys(json.load(response))
        except (OSError, http.client.HTTPException, ValueError, TypeError):
            # A failed connection or an HTTP error, a cut-off answer, or one that isn't a key set.
            # The keys already fetched stay.
            self._last_fetch_failed = True
        else:
            self._fetched_at = self._tried_at
            self._last_fetch_failed = False


def usable_keys(key_set: Any) -> dict[str, jwt.PyJWK]:
    """The signing keys in a JSON Web Key Set, by key id, leaving out any we don't accept."""
    if not isinstance(key_set, dict) or not isinstance(key_set.get("keys"), list):
        raise TypeError("Not a JSON Web Key Set.")
    keys = {}
    for data in key_set["keys"]:
        try:
            key = jwt.PyJWK(data)
        except jwt.PyJWTError:
            continue
        if key.key_id and key.algorithm_name in ALGORITHMS:
            keys[key.key_id] = key
    return keys


class StandIn:
    """The local stand-in: signs tokens for the made-up people, with a P-256 key kept beside the
    local database and made on first use, so a sign-in lasts through a restart (3.12)."""

    name = STAND_IN_ISSUER

    def __init__(self, folder: Path) -> None:
        self.key_path = folder / STAND_IN_KEY_FILE
        self._private_key: ec.EllipticCurvePrivateKey | None = None
        self._public_key: jwt.PyJWK | None = None
        self._lock = threading.Lock()

    def key_for(self, kid: str | None) -> jwt.PyJWK:
        if self._public_key is None:
            jwk = ECAlgorithm.to_jwk(self.private_key().public_key(), as_dict=True)
            self._public_key = jwt.PyJWK(jwk, algorithm="ES256")
        return self._public_key

    def sign(self, person: SignedIn) -> str:
        """A token for a made-up person, shaped like Supabase's, that lasts 30 days."""
        now = datetime.now(UTC)
        claims = {
            "iss": self.name,
            "aud": AUDIENCE,
            "role": AUDIENCE,
            "sub": person.id,
            "email": person.email,
            "user_metadata": {"display_name": person.display_name} if person.display_name else {},
            "is_anonymous": False,
            "iat": now,
            "exp": now + STAND_IN_LIFETIME,
        }
        return jwt.encode(claims, self.private_key(), algorithm="ES256")

    def private_key(self) -> ec.EllipticCurvePrivateKey:
        with self._lock:
            if self._private_key is None:
                self._private_key = self._read_key() if self.key_path.exists() else self._make_key()
            return self._private_key

    def _make_key(self) -> ec.EllipticCurvePrivateKey:
        key = ec.generate_private_key(ec.SECP256R1())
        pem = key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
        self.key_path.parent.mkdir(parents=True, exist_ok=True)
        try:
            # "x" refuses to replace a key another copy of the backend has just made.
            with open(self.key_path, "xb", opener=_private_file) as file:
                file.write(pem)
        except FileExistsError:
            return self._read_key()
        return key

    def _read_key(self) -> ec.EllipticCurvePrivateKey:
        key = serialization.load_pem_private_key(self.key_path.read_bytes(), password=None)
        if not isinstance(key, ec.EllipticCurvePrivateKey):
            raise TypeError(f"{self.key_path} isn't the stand-in's P-256 key.")
        return key


def _private_file(path: str, flags: int) -> int:
    """Opens a new file that only this user can read, where the system allows it."""
    return os.open(path, flags, 0o600)


def issuer_for(setup: Setup) -> Issuer:
    if setup.sign_in == "local":
        return StandIn(Path(setup.database).parent)
    if not setup.supabase_url:
        raise ValueError("The Supabase setup needs SUPABASE_URL.")
    return SupabaseKeys(setup.supabase_url)


def check_token(token: str, issuer: Issuer) -> SignedIn:
    """Who the token belongs to, if it's valid (3.12): signed with one of the issuer's keys, not
    expired, for the audience `authenticated`, from that issuer, and not an anonymous sign-in."""
    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError:
        raise NotSignedIn from None
    algorithm = header.get("alg")
    kid = header.get("kid")
    if algorithm not in ALGORITHMS or not (kid is None or isinstance(kid, str)):
        raise NotSignedIn
    key = issuer.key_for(kid)
    if key is None:
        raise NotSignedIn
    try:
        claims = jwt.decode(
            token,
            key,
            algorithms=[algorithm],
            audience=AUDIENCE,
            issuer=issuer.name,
            leeway=LEEWAY,
            options={"require": ["exp", "iat", "iss", "aud", "sub"]},
        )
    except jwt.PyJWTError:
        raise NotSignedIn from None
    return person_from(claims)


def person_from(claims: dict[str, Any]) -> SignedIn:
    """The person's id, email and display name (R26). Supabase always sends `is_anonymous`, so a
    token without it isn't one of theirs."""
    if claims.get("is_anonymous") is not False:
        raise NotSignedIn
    person_id, email = claims.get("sub"), claims.get("email")
    if not isinstance(person_id, str) or not person_id or not isinstance(email, str) or not email:
        raise NotSignedIn
    metadata = claims.get("user_metadata")
    name = metadata.get("display_name") if isinstance(metadata, dict) else None
    display_name = name.strip() if isinstance(name, str) and name.strip() else None
    return SignedIn.of(person_id, email, display_name)


def ensure_person(engine: Engine, who: SignedIn) -> None:
    """Keeps `people` up to date from the token, so a new person is added and a changed name shows
    on every record they added (R26).

    It reads first, and writes only when something has changed, in its own short transaction that
    takes the write lock up front: SQLite can't turn a read into a write once another connection
    has written (Risk 5).
    """
    with engine.connect() as conn:
        with conn.begin():
            if _is_up_to_date(conn, who):
                return
        conn.execution_options(**{db.WRITES: True})
        with conn.begin():
            # Read again under the lock: another request may have added them in between.
            row = conn.execute(select(people).where(people.c.id == who.id)).first()
            if row is None:
                conn.execute(
                    insert(people).values(id=who.id, email=who.email, display_name=who.display_name)
                )
            elif (row.email, row.display_name) != (who.email, who.display_name):
                conn.execute(
                    update(people)
                    .where(people.c.id == who.id)
                    .values(email=who.email, display_name=who.display_name, updated_at=db.utcnow())
                )


def _is_up_to_date(conn: Connection, who: SignedIn) -> bool:
    row = conn.execute(
        select(people.c.email, people.c.display_name).where(people.c.id == who.id)
    ).first()
    return row is not None and (row.email, row.display_name) == (who.email, who.display_name)


def bearer_token(authorization: str | None) -> str:
    """The token from `Authorization: Bearer <token>`."""
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise NotSignedIn
    return token.strip()


def sign_in(engine: Engine, issuer: Issuer, authorization: str | None) -> SignedIn:
    """Checks the request's token and makes sure its person is in `people`."""
    person = check_token(bearer_token(authorization), issuer)
    ensure_person(engine, person)
    return person


def needs_sign_in(path: str, open_routes: frozenset[str]) -> bool:
    return (path == "/api" or path.startswith("/api/")) and path not in open_routes


def install(app: FastAPI, setup: Setup) -> None:
    """The sign-in check, as middleware, so it runs before anything else, a request's body
    included (Risk 4). Every `/api/...` request needs a valid token apart from the open routes,
    and with the stand-in, its own sign-in route (Q9)."""
    issuer = issuer_for(setup)
    app.state.issuer = issuer
    open_routes = (OPEN_ROUTES | {LOCAL_SIGN_IN}) if setup.sign_in == "local" else OPEN_ROUTES

    @app.middleware("http")
    async def require_sign_in(request: Request, call_next):
        if not needs_sign_in(request.url.path, open_routes):
            return await call_next(request)
        try:
            # Checking a token can fetch Supabase's keys, and ensure_person writes, so neither
            # runs on the event loop.
            request.state.person = await run_in_threadpool(
                sign_in, request.app.state.engine, issuer, request.headers.get("authorization")
            )
        except NotSignedIn:
            return JSONResponse(
                status_code=401,
                content={"detail": SIGN_IN_TO_CONTINUE},
                headers={"WWW-Authenticate": "Bearer"},
            )
        except KeysUnavailable:
            return JSONResponse(status_code=503, content={"detail": KEYS_UNAVAILABLE})
        return await call_next(request)


def current_person(request: Request) -> SignedIn:
    """The person the sign-in check found for this request."""
    person = getattr(request.state, "person", None)
    if person is None:
        raise HTTPException(status_code=401, detail=SIGN_IN_TO_CONTINUE)
    return person


CurrentPerson = Annotated[SignedIn, Depends(current_person)]
