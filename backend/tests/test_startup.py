"""Startup: tables, sample data for a new database only, restart, default path, pragmas, indexes."""

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, insert, inspect
from sqlalchemy.exc import IntegrityError

from backend import settings
from backend.db import activities, contacts, deals, make_engine, organizations
from backend.main import create_app


def start(path: Path) -> tuple[TestClient, object]:
    app = create_app(path)
    return TestClient(app), app


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_a_new_database_gets_tables_and_sample_data(db_file):
    assert not db_file.exists()
    client, app = start(db_file)
    with client:
        names = set(inspect(app.state.engine).get_table_names())
        assert {"organizations", "contacts", "deals", "activities"} <= names
        assert len(client.get("/api/organizations").json()) == 30
        assert len(client.get("/api/deals").json()) == 70
    app.state.engine.dispose()


def test_an_emptied_database_is_not_filled_again(db_file):
    client, app = start(db_file)
    with client:
        for org in client.get("/api/organizations").json():
            client.delete(f"/api/organizations/{org['id']}")
        for contact in client.get("/api/contacts").json():
            client.delete(f"/api/contacts/{contact['id']}")
    app.state.engine.dispose()

    client, app = start(db_file)
    with client:
        assert client.get("/api/organizations").json() == []
        assert client.get("/api/contacts").json() == []
    app.state.engine.dispose()


def test_changes_are_still_there_after_a_restart(engine, db_file):
    client, app = start(db_file)
    with client:
        org = client.post("/api/organizations", json={"name": "Saved Co"}).json()
    app.state.engine.dispose()

    client, app = start(db_file)
    with client:
        assert client.get(f"/api/organizations/{org['id']}").json()["name"] == "Saved Co"
    app.state.engine.dispose()


def test_the_default_path_is_data_accountable_db_under_the_repo_root(monkeypatch):
    monkeypatch.delenv("ACCOUNTABLE_DB")
    expected = Path(__file__).resolve().parents[2] / "data" / "accountable.db"
    assert settings.DEFAULT_DB == expected
    assert settings.db_path() == expected


def test_the_database_path_comes_from_accountable_db(tmp_path, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_DB", str(tmp_path / "elsewhere" / "crm.db"))
    assert settings.db_path() == (tmp_path / "elsewhere" / "crm.db").resolve()
    # Working out the path makes nothing, so a test that asks never creates data/.
    assert not (tmp_path / "elsewhere").exists()


def test_a_new_database_in_a_new_folder_gets_the_folder(tmp_path):
    path = tmp_path / "new" / "folder" / "crm.db"
    app = create_app(path)
    assert path.is_file()
    app.state.engine.dispose()


def test_today_is_the_computer_date_unless_a_test_sets_it(monkeypatch):
    from datetime import date

    assert settings.today() == date(2026, 12, 3)
    monkeypatch.delenv("ACCOUNTABLE_TODAY")
    assert settings.today() == date.today()


def test_every_connection_has_foreign_keys_on_and_wal(engine):
    for _ in range(2):
        with engine.connect() as conn:
            assert conn.exec_driver_sql("PRAGMA foreign_keys").scalar() == 1
            assert conn.exec_driver_sql("PRAGMA journal_mode").scalar() == "wal"
            assert conn.exec_driver_sql("PRAGMA busy_timeout").scalar() == 5000


def test_the_indexes_in_3_3_exist(engine):
    found = {
        tuple(ix["column_names"])
        for table in ("contacts", "deals", "activities")
        for ix in inspect(engine).get_indexes(table)
    }
    for columns in [
        ("organization_id",),  # contacts and deals
        ("main_contact_id",),
        ("stage", "position"),
        ("close_date",),
        ("contact_id",),
        ("deal_id",),
        ("occurred_at",),
        ("follow_up_date",),
    ]:
        assert columns in found, columns
    contact_ix = {tuple(ix["column_names"]) for ix in inspect(engine).get_indexes("contacts")}
    deal_ix = {tuple(ix["column_names"]) for ix in inspect(engine).get_indexes("deals")}
    assert ("organization_id",) in contact_ix and ("organization_id",) in deal_ix


@pytest.mark.parametrize(
    ("table", "values"),
    [
        (contacts, {"name": "X", "status": "vip"}),
        (deals, {"name": "X", "organization_id": 1, "stage": "maybe", "value": 1, "probability": 10,
                 "close_date": "2027-01-01", "furthest_stage": "new"}),
        (deals, {"name": "X", "organization_id": 1, "stage": "new", "value": -1, "probability": 10,
                 "close_date": "2027-01-01", "furthest_stage": "new"}),
        (deals, {"name": "X", "organization_id": 1, "stage": "new", "value": 1, "probability": 101,
                 "close_date": "2027-01-01", "furthest_stage": "new"}),
        (deals, {"name": "X", "organization_id": 1, "stage": "lost", "value": 1, "probability": 0,
                 "close_date": "2027-01-01", "furthest_stage": "lost"}),
        (deals, {"name": "X", "organization_id": 999, "stage": "new", "value": 1, "probability": 10,
                 "close_date": "2027-01-01", "furthest_stage": "new"}),
        (activities, {"kind": "meeting", "contact_id": 1, "description": "x", "occurred_at": "2026-12-01T10:00:00Z"}),
        (activities, {"kind": "note", "description": "x", "occurred_at": "2026-12-01T10:00:00Z"}),
        (activities, {"kind": "note", "contact_id": 1, "deal_id": 1, "description": "x",
                      "occurred_at": "2026-12-01T10:00:00Z"}),
    ],
)
def test_the_tables_check_their_columns(engine, table, values):
    from datetime import date

    if "close_date" in values:
        values = {**values, "close_date": date.fromisoformat(values["close_date"])}
    with engine.begin() as conn:
        org = conn.execute(insert(organizations).values(name="Org")).inserted_primary_key[0]
        contact = conn.execute(insert(contacts).values(name="C", organization_id=org)).inserted_primary_key[0]
        conn.execute(
            insert(deals).values(name="D", organization_id=org, stage="new", value=1, probability=10,
                                 close_date=date(2027, 1, 1), furthest_stage="new")
        )
        assert contact == 1
    with pytest.raises(IntegrityError):
        with engine.begin() as conn:
            conn.execute(insert(table).values(**values))
    with engine.begin() as conn:
        conn.execute(delete(organizations))


def test_records_get_created_and_updated_times_in_utc(client, make_org):
    org = make_org()
    engine = make_engine(settings.db_path())
    with engine.connect() as conn:
        row = conn.execute(organizations.select().where(organizations.c.id == org["id"])).one()
    engine.dispose()
    assert row.created_at.endswith("Z") and row.updated_at.endswith("Z")
