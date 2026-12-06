"""Each test gets its own temporary database and a fixed today of 2026-12-03, and its client is
signed in as Priya Shah."""

import os
import shutil
from collections.abc import Iterator
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from backend import migrate, settings
from backend.db import make_engine
from backend.main import create_app
from backend.seed import MADE_UP_PEOPLE, MadeUpPerson
from backend.settings import Setup

TODAY = "2026-12-03"


def guard(path: Path | str) -> None:
    """No test may touch the real database."""
    if Path(path).resolve() == settings.DEFAULT_DB.resolve():
        pytest.exit(
            "A test tried to use data/accountable.db. Tests must use their own database.", 2
        )


def local_at(path: Path) -> Setup:
    """The local setup, on a database other than the test's own."""
    guard(path)
    return replace(settings.local(), database=path)


@pytest.fixture(autouse=True)
def isolated(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    db = tmp_path / "test.db"
    monkeypatch.setenv("ACCOUNTABLE_DB", str(db))
    monkeypatch.setenv("ACCOUNTABLE_TODAY", TODAY)
    monkeypatch.delenv("TEAM_TIME_ZONE", raising=False)
    guard(settings.db_path())
    return db


@pytest.fixture
def db_file(isolated: Path) -> Path:
    return isolated


@pytest.fixture(scope="session")
def migrated(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """A database that has had every migration and has no sample data, made once per run."""
    path = tmp_path_factory.mktemp("migrated") / "migrated.db"
    eng = make_engine(local_at(path))
    migrate.bring_up_to_date(eng)
    eng.dispose()  # the last connection to close writes the WAL back into the file
    return path


@pytest.fixture
def engine(db_file: Path, migrated: Path):
    """An engine on a copy of the migrated database, so startup doesn't fill it. Copying is quicker
    than running the migrations again for every test (Q11)."""
    guard(db_file)
    shutil.copyfile(migrated, db_file)
    eng = make_engine(settings.local())
    yield eng
    eng.dispose()


def sign_in(client: TestClient, person: MadeUpPerson = MADE_UP_PEOPLE[0]) -> TestClient:
    """Signs the client in as a made-up person, through the stand-in (3.12)."""
    response = client.post("/api/local/sign-in", json={"person_id": person.id})
    client.headers["Authorization"] = f"Bearer {ok(response)['token']}"
    return client


def local_client(app) -> TestClient:
    # The API answers only requests addressed to 127.0.0.1 or localhost (Q7), not "testserver".
    return TestClient(app, base_url="http://127.0.0.1")


@pytest.fixture
def client(engine) -> Iterator[TestClient]:
    """Signed in as Priya Shah. The first request adds her to `people`."""
    app = create_app(settings.local())
    with local_client(app) as c:
        yield sign_in(c)
    app.state.engine.dispose()


@pytest.fixture
def sign_in_as(client: TestClient):
    """Switches the client to another made-up person, such as sign_in_as(MADE_UP_PEOPLE[1])."""

    def switch(person: MadeUpPerson) -> None:
        sign_in(client, person)

    return switch


@pytest.fixture
def anonymous_client(client: TestClient) -> Iterator[TestClient]:
    """A client on the same app that sends no token."""
    with local_client(client.app) as c:
        yield c


def ok(response: Any, status: int = 200) -> Any:
    assert response.status_code == status, response.text
    return response.json() if response.content else None


@pytest.fixture
def make_org(client: TestClient):
    def make(name: str = "Harbor Health", **fields: Any) -> dict:
        return ok(client.post("/api/organizations", json={"name": name, **fields}), 201)

    return make


@pytest.fixture
def make_contact(client: TestClient):
    def make(name: str = "Dana Reyes", organization: dict | None = None, **fields: Any) -> dict:
        body = {
            "name": name,
            "organization_id": organization["id"] if organization else None,
            **fields,
        }
        return ok(client.post("/api/contacts", json=body), 201)

    return make


@pytest.fixture
def make_deal(client: TestClient):
    def make(
        organization: dict,
        name: str = "Website rebuild",
        stage: str = "new",
        value: int = 50_000,
        close_date: str = "2027-01-15",
        main_contact: dict | None = None,
        **fields: Any,
    ) -> dict:
        body = {
            "name": name,
            "organization_id": organization["id"],
            "stage": stage,
            "value": value,
            "close_date": close_date,
            "main_contact_id": main_contact["id"] if main_contact else None,
            **fields,
        }
        return ok(client.post("/api/deals", json=body), 201)

    return make


@pytest.fixture
def log_activity(client: TestClient):
    def log(
        contact: dict | None = None,
        deal: dict | None = None,
        description: str = "Called about the budget",
        kind: str = "call",
        **fields: Any,
    ) -> dict:
        body = {
            "kind": kind,
            "description": description,
            "contact_id": contact["id"] if contact else None,
            "deal_id": deal["id"] if deal else None,
            **fields,
        }
        return ok(client.post("/api/activities", json=body), 201)

    return log


def pytest_sessionstart(session: pytest.Session) -> None:
    """Point the whole run at a throwaway path before anything can open the real database."""
    if os.environ.get("ACCOUNTABLE_DB"):
        guard(os.environ["ACCOUNTABLE_DB"])
