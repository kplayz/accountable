"""The backend keeps `people` up to date from each sign-in (R26, 3.12, Risk 5)."""

import threading
import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi import FastAPI
from sqlalchemy import event, select

from backend.auth import SignedIn, StandIn
from backend.db import people
from backend.tests.conftest import ok


@pytest.fixture
def signed_in_as(db_file):
    """Headers for a request from anyone, as if Supabase had signed them in. The stand-in's key
    signs them, since the tests never reach Supabase."""
    stand_in = StandIn(db_file.parent)

    def headers(person_id: str, email: str, display_name: str | None) -> dict[str, str]:
        token = stand_in.sign(SignedIn.of(person_id, email, display_name))
        return {"Authorization": f"Bearer {token}"}

    return headers


def person_row(engine, person_id: str):
    with engine.connect() as conn:
        return conn.execute(select(people).where(people.c.id == person_id)).first()


def test_a_first_request_adds_the_person(anonymous_client, signed_in_as, engine):
    alex = str(uuid.uuid4())
    assert person_row(engine, alex) is None
    headers = signed_in_as(alex, "alex@example.com", "Alex Moreno")
    ok(anonymous_client.get("/api/organizations", headers=headers))
    row = person_row(engine, alex)
    assert (row.email, row.display_name) == ("alex@example.com", "Alex Moreno")


def test_a_new_name_in_the_token_shows_on_every_record_they_added(anonymous_client, signed_in_as):
    alex = str(uuid.uuid4())
    before = signed_in_as(alex, "alex@example.com", "Alex Moreno")
    org = ok(
        anonymous_client.post("/api/organizations", json={"name": "Tallis"}, headers=before), 201
    )
    contact = ok(
        anonymous_client.post("/api/contacts", json={"name": "Dana Reyes"}, headers=before), 201
    )
    assert org["created_by"] == {"id": alex, "name": "Alex Moreno"}

    # Their name and email change in Supabase, and their next token carries them.
    after = signed_in_as(alex, "alex.reyes@example.com", "Alex Moreno-Reyes")
    renamed = {"id": alex, "name": "Alex Moreno-Reyes"}
    org = ok(anonymous_client.get(f"/api/organizations/{org['id']}", headers=after))
    contact = ok(anonymous_client.get(f"/api/contacts/{contact['id']}", headers=after))
    assert (org["created_by"], org["updated_by"]) == (renamed, renamed)
    assert (contact["created_by"], contact["updated_by"]) == (renamed, renamed)
    assert ok(anonymous_client.get("/api/me", headers=after))["email"] == "alex.reyes@example.com"


@pytest.mark.parametrize("display_name", [None, "", "   "])
def test_no_display_name_means_the_email(anonymous_client, signed_in_as, engine, display_name):
    """R26: records show the email. /api/me says there's no name, so the initials can come from
    the email (2.8)."""
    sam = str(uuid.uuid4())
    headers = signed_in_as(sam, "sam.lee@example.com", display_name)
    org = ok(
        anonymous_client.post("/api/organizations", json={"name": "Tallis"}, headers=headers), 201
    )
    assert org["created_by"] == {"id": sam, "name": "sam.lee@example.com"}
    assert ok(anonymous_client.get("/api/me", headers=headers))["name"] is None
    assert person_row(engine, sam).display_name is None


def test_an_unchanged_token_writes_nothing(anonymous_client, signed_in_as):
    """Risk 5: a request that only reads mustn't write `people`, or take the write lock, to keep it
    up to date."""
    headers = signed_in_as(str(uuid.uuid4()), "alex@example.com", "Alex Moreno")
    ok(anonymous_client.get("/api/me", headers=headers))

    statements: list[str] = []

    def record(_conn, _cursor, statement: str, *_args) -> None:
        statements.append(" ".join(statement.split()[:2]).upper())

    app = anonymous_client.app
    assert isinstance(app, FastAPI)
    event.listen(app.state.engine, "before_cursor_execute", record)
    try:
        ok(anonymous_client.get("/api/me", headers=headers))
    finally:
        event.remove(app.state.engine, "before_cursor_execute", record)
    assert "BEGIN" in statements
    assert not [s for s in statements if s.startswith(("INSERT", "UPDATE", "BEGIN IMMEDIATE"))]


def test_first_requests_that_arrive_together_add_the_person_once(
    anonymous_client, signed_in_as, engine
):
    """Two tabs opening at once: both requests find the person missing, and both succeed."""
    together = threading.Barrier(2)

    def first_request(headers: dict[str, str]) -> int:
        together.wait()
        return anonymous_client.get("/api/me", headers=headers).status_code

    results = []
    with ThreadPoolExecutor(max_workers=2) as pool:
        for _ in range(5):
            person_id = str(uuid.uuid4())
            headers = signed_in_as(person_id, "alex@example.com", "Alex Moreno")
            results += list(pool.map(first_request, [headers, headers]))
            assert person_row(engine, person_id) is not None
    assert results == [200] * 10
