"""Each test gets its own temporary database and a fixed today of 2026-12-03."""

import os
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from backend import settings
from backend.db import make_engine, metadata
from backend.main import create_app

TODAY = "2026-12-03"


def guard(path: Path | str) -> None:
    """No test may touch the real database."""
    if Path(path).resolve() == settings.DEFAULT_DB.resolve():
        pytest.exit(
            "A test tried to use data/accountable.db. Tests must use their own database.", 2
        )


@pytest.fixture(autouse=True)
def isolated(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    db = tmp_path / "test.db"
    monkeypatch.setenv("ACCOUNTABLE_DB", str(db))
    monkeypatch.setenv("ACCOUNTABLE_TODAY", TODAY)
    guard(settings.db_path())
    return db


@pytest.fixture
def db_file(isolated: Path) -> Path:
    return isolated


@pytest.fixture
def engine(db_file: Path):
    """An engine on an empty database that already has its tables, so startup doesn't seed it."""
    guard(db_file)
    eng = make_engine(db_file)
    metadata.create_all(eng)
    yield eng
    eng.dispose()


@pytest.fixture
def client(engine, db_file: Path) -> Iterator[TestClient]:
    app = create_app(db_file)
    # The API answers only requests addressed to 127.0.0.1 or localhost (Q7), not "testserver".
    with TestClient(app, base_url="http://127.0.0.1") as c:
        yield c
    app.state.engine.dispose()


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
