"""Every API route needs a sign-in (Q9), and the local stand-in's sign-in (3.4, 3.12)."""

import re
from collections.abc import Iterator
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import FastAPI
from fastapi.routing import iter_route_contexts
from fastapi.testclient import TestClient

from backend import settings
from backend.auth import StandIn
from backend.main import create_app
from backend.seed import MADE_UP_PEOPLE
from backend.tests.conftest import local_client, ok, sign_in

PRIYA, SAM, LENA, JORDAN = MADE_UP_PEOPLE
SIGN_IN_TO_CONTINUE = {"detail": "Sign in to continue."}
OPEN_ROUTES = {"/api/health", "/api/sign-in-settings", "/api/local/sign-in"}


def stand_in_token(
    db_file: Path, key: ec.EllipticCurvePrivateKey | None = None, **changes: Any
) -> str:
    """A token like the stand-in's for Priya Shah, with `changes`, signed with this copy's key
    unless another is given."""
    now = datetime.now(UTC)
    claims = {
        "iss": "accountable-local-stand-in",
        "aud": "authenticated",
        "role": "authenticated",
        "sub": PRIYA.id,
        "email": PRIYA.email,
        "user_metadata": {"display_name": PRIYA.display_name},
        "is_anonymous": False,
        "iat": now,
        "exp": now + timedelta(hours=1),
        **changes,
    }
    return jwt.encode(claims, key or StandIn(db_file.parent).private_key(), algorithm="ES256")


def bad_tokens(db_file: Path) -> dict[str, dict[str, str]]:
    """The Authorization headers that mustn't get a request in, by what's wrong with them."""
    an_hour_ago = datetime.now(UTC) - timedelta(hours=1)
    another_copy = ec.generate_private_key(ec.SECP256R1())
    return {
        "no token": {},
        "malformed": {"Authorization": "Bearer not-a-token"},
        "not a bearer token": {"Authorization": f"Basic {stand_in_token(db_file)}"},
        "expired": {
            "Authorization": "Bearer "
            + stand_in_token(db_file, iat=an_hour_ago - timedelta(hours=1), exp=an_hour_ago)
        },
        "signed with another key": {
            "Authorization": f"Bearer {stand_in_token(db_file, key=another_copy)}"
        },
        "wrong audience": {"Authorization": f"Bearer {stand_in_token(db_file, aud='anon')}"},
        "anonymous": {"Authorization": f"Bearer {stand_in_token(db_file, is_anonymous=True)}"},
    }


def api_routes(client: TestClient) -> list[tuple[str, str]]:
    """Every method and path in the app's own route list, with 1 for each id. FastAPI keeps
    included routers nested in `app.routes`, and iter_route_contexts lists what's inside them."""
    app = client.app
    assert isinstance(app, FastAPI)
    return [
        (method, re.sub(r"\{[^}]+\}", "1", route.path))
        for route in iter_route_contexts(app.routes)
        if route.path and route.path.startswith("/api/")
        for method in sorted(route.methods or ())
    ]


@pytest.mark.parametrize(
    "what",
    [
        "no token",
        "malformed",
        "not a bearer token",
        "expired",
        "signed with another key",
        "wrong audience",
        "anonymous",
    ],
)
def test_every_route_refuses_a_request_without_a_valid_sign_in(anonymous_client, db_file, what):
    """Q9: 401 and the message on every route but the three open ones, before anything else."""
    headers = bad_tokens(db_file)[what]
    routes = api_routes(anonymous_client)
    assert len(routes) > 20  # the whole API, not a few routes that happened to load
    refused = {
        (method, path): (response.status_code, response.json())
        for method, path in routes
        if path not in OPEN_ROUTES
        for response in [anonymous_client.request(method, path, headers=headers)]
    }
    assert refused == {route: (401, SIGN_IN_TO_CONTINUE) for route in refused}


def test_the_open_routes_need_no_sign_in(anonymous_client, db_file):
    expired = stand_in_token(
        db_file,
        iat=datetime.now(UTC) - timedelta(days=2),
        exp=datetime.now(UTC) - timedelta(days=1),
    )
    for headers in ({}, {"Authorization": f"Bearer {expired}"}):
        assert ok(anonymous_client.get("/api/health", headers=headers)) == {"status": "ok"}
        assert ok(anonymous_client.get("/api/sign-in-settings", headers=headers))["kind"] == "local"
        ok(
            anonymous_client.post(
                "/api/local/sign-in", json={"person_id": PRIYA.id}, headers=headers
            )
        )


def test_a_malformed_body_with_no_token_gets_401_not_422(anonymous_client):
    """Risk 4: the sign-in is checked before the body is read."""
    response = anonymous_client.post(
        "/api/organizations", content=b"{not json", headers={"Content-Type": "application/json"}
    )
    assert (response.status_code, response.json()) == (401, SIGN_IN_TO_CONTINUE)


def test_an_api_address_that_isnt_a_route_needs_a_sign_in_first(client, anonymous_client):
    assert anonymous_client.get("/api/nope").status_code == 401
    assert client.get("/api/nope").status_code == 404


@pytest.mark.parametrize("person", MADE_UP_PEOPLE, ids=lambda person: person.email)
def test_the_stand_in_signs_in_each_made_up_person(client, sign_in_as, person):
    sign_in_as(person)
    assert ok(client.get("/api/me")) == {
        "id": person.id,
        "name": person.display_name,
        "email": person.email,
        "today": "2026-12-03",
    }


@pytest.mark.parametrize(
    "body",
    [
        {"person_id": "00000000-0000-4000-8000-000000000099"},
        {"person_id": ""},
        {"person_id": 1},
        {"person_id": [PRIYA.id]},
        {},
    ],
)
def test_the_stand_in_refuses_anyone_but_the_made_up_people(anonymous_client, body):
    response = anonymous_client.post("/api/local/sign-in", json=body)
    assert response.status_code == 422, response.text
    assert response.json()["detail"][0]["loc"] == ["body", "person_id"]


def test_the_stand_in_says_who_to_choose(anonymous_client):
    response = anonymous_client.post("/api/local/sign-in", json={"person_id": "someone"})
    assert response.json()["detail"][0]["msg"] == "Choose one of the made-up people."


def test_the_stand_ins_tokens_last_30_days(anonymous_client):
    token = ok(anonymous_client.post("/api/local/sign-in", json={"person_id": SAM.id}))["token"]
    claims = jwt.decode(token, options={"verify_signature": False})
    assert claims["exp"] - claims["iat"] == timedelta(days=30).total_seconds()


def test_the_stand_ins_key_is_kept_beside_the_database_so_a_sign_in_lasts_a_restart(
    engine, db_file
):
    first = create_app(settings.local())
    with local_client(first) as c:
        token = sign_in(c, LENA).headers["Authorization"]
    first.state.engine.dispose()
    assert (db_file.parent / "stand-in-key.pem").is_file()

    restarted = create_app(settings.local())
    with local_client(restarted) as c:
        me = ok(c.get("/api/me", headers={"Authorization": token}))
    restarted.state.engine.dispose()
    assert me["name"] == "Lena Ortiz"


def test_sign_in_settings_with_the_stand_in_list_the_made_up_people(anonymous_client):
    assert ok(anonymous_client.get("/api/sign-in-settings")) == {
        "kind": "local",
        "people": [
            {"id": PRIYA.id, "name": "Priya Shah", "email": "priya@accountable.example"},
            {"id": SAM.id, "name": "Sam Okafor", "email": "sam@accountable.example"},
            {"id": LENA.id, "name": "Lena Ortiz", "email": "lena@accountable.example"},
            # No display name, so the frontend takes the initials from the email (2.8).
            {"id": JORDAN.id, "name": None, "email": "jordan@accountable.example"},
        ],
    }


@pytest.fixture
def supabase_client(engine) -> Iterator[TestClient]:
    """The Supabase setup's sign-in, on the test's own SQLite database. It never reaches
    Supabase: nothing here needs its keys."""
    setup = replace(
        settings.local(),
        sign_in="supabase",
        supabase_url="https://project-ref.supabase.co",
        publishable_key="sb_publishable_test",
    )
    app = create_app(setup)
    with local_client(app) as c:
        yield c
    app.state.engine.dispose()


def test_sign_in_settings_against_supabase_give_the_project_and_its_publishable_key(
    supabase_client,
):
    assert ok(supabase_client.get("/api/sign-in-settings")) == {
        "kind": "supabase",
        "url": "https://project-ref.supabase.co",
        "publishable_key": "sb_publishable_test",
    }


def test_against_supabase_the_stand_ins_sign_in_isnt_there(supabase_client):
    assert ("POST", "/api/local/sign-in") not in api_routes(supabase_client)
    response = supabase_client.post("/api/local/sign-in", json={"person_id": PRIYA.id})
    assert (response.status_code, response.json()) == (401, SIGN_IN_TO_CONTINUE)


def test_me_gives_the_signed_in_person_and_today(client):
    assert ok(client.get("/api/me")) == {
        "id": PRIYA.id,
        "name": "Priya Shah",
        "email": "priya@accountable.example",
        "today": "2026-12-03",
    }
