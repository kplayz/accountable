"""Startup: tables, sample data for a new database only, restart, default path, pragmas, indexes,
saves that arrive together, and the hosts the API answers."""

import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import delete, insert, inspect
from sqlalchemy.exc import IntegrityError, OperationalError

from backend import settings
from backend.db import activities, contacts, deals, make_engine, organizations
from backend.main import create_app
from backend.settings import Setup
from backend.tests.conftest import local_at, local_client, sign_in


def start(path: Path) -> tuple[TestClient, FastAPI]:
    """The app on that database, and a client signed in as Priya Shah."""
    app = create_app(local_at(path))
    return sign_in(local_client(app)), app


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_a_new_database_gets_tables_and_sample_data(db_file):
    assert not db_file.exists()
    client, app = start(db_file)
    with client:
        names = set(inspect(app.state.engine).get_table_names())
        assert {"people", "organizations", "contacts", "deals", "activities"} <= names
        assert len(client.get("/api/organizations").json()) == 30
        assert len(client.get("/api/deals").json()) == 70
    app.state.engine.dispose()


def test_an_emptied_database_is_not_filled_again(db_file):
    """Startup decides by whether the tables exist, never by whether they're empty. The records
    are cleared in one go: deleting them one by one through the API is test_deletes.py's job."""
    client, app = start(db_file)
    with client:
        assert client.get("/api/organizations").json()
    with app.state.engine.begin() as conn:
        for table in (activities, deals, contacts, organizations):
            conn.execute(delete(table))
    app.state.engine.dispose()

    client, app = start(db_file)
    with client:
        assert client.get("/api/organizations").json() == []
        assert client.get("/api/contacts").json() == []
    app.state.engine.dispose()


def test_a_first_start_that_stops_while_loading_sample_data_loads_it_next_time(
    db_file, monkeypatch
):
    """The tables and the sample data go in together, so a first start that stops halfway, such as
    with Ctrl+C, leaves nothing behind, and the next start sees a new database and fills it."""
    import backend.seed

    def stops_halfway(conn, today):
        conn.execute(insert(organizations).values(name="Half loaded"))
        raise RuntimeError("stopped while loading the sample data")

    with monkeypatch.context() as m:
        m.setattr(backend.seed, "build", stops_halfway)
        with pytest.raises(RuntimeError):
            create_app(settings.local())

    client, app = start(db_file)
    with client:
        names = [org["name"] for org in client.get("/api/organizations").json()]
        assert len(names) == 30
        assert "Half loaded" not in names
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
    assert settings.local().database == expected


def test_the_database_path_comes_from_accountable_db(tmp_path, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_DB", str(tmp_path / "elsewhere" / "crm.db"))
    assert settings.db_path() == (tmp_path / "elsewhere" / "crm.db").resolve()
    # Working out the path makes nothing, so a test that asks never creates data/.
    assert not (tmp_path / "elsewhere").exists()


def test_a_new_database_in_a_new_folder_gets_the_folder(tmp_path):
    path = tmp_path / "new" / "folder" / "crm.db"
    app = create_app(local_at(path))
    assert path.is_file()
    app.state.engine.dispose()


def test_today_is_the_computer_date_unless_a_test_sets_it(monkeypatch):
    from datetime import date

    assert settings.today(settings.local()) == date(2026, 12, 3)
    monkeypatch.delenv("ACCOUNTABLE_TODAY")
    assert settings.today(settings.local()) == date.today()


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
    for table in ("organizations", "contacts", "deals", "activities"):
        indexed = {tuple(ix["column_names"]) for ix in inspect(engine).get_indexes(table)}
        assert {("created_by",), ("updated_by",)} <= indexed, table


@pytest.mark.parametrize(
    ("table", "values"),
    [
        (contacts, {"name": "X", "status": "vip"}),
        (
            deals,
            {
                "name": "X",
                "organization_id": 1,
                "stage": "maybe",
                "value": 1,
                "probability": 10,
                "close_date": "2027-01-01",
                "furthest_stage": "new",
            },
        ),
        (
            deals,
            {
                "name": "X",
                "organization_id": 1,
                "stage": "new",
                "value": -1,
                "probability": 10,
                "close_date": "2027-01-01",
                "furthest_stage": "new",
            },
        ),
        (
            deals,
            {
                "name": "X",
                "organization_id": 1,
                "stage": "new",
                "value": 1,
                "probability": 101,
                "close_date": "2027-01-01",
                "furthest_stage": "new",
            },
        ),
        (
            deals,
            {
                "name": "X",
                "organization_id": 1,
                "stage": "lost",
                "value": 1,
                "probability": 0,
                "close_date": "2027-01-01",
                "furthest_stage": "lost",
            },
        ),
        (
            deals,
            {
                "name": "X",
                "organization_id": 999,
                "stage": "new",
                "value": 1,
                "probability": 10,
                "close_date": "2027-01-01",
                "furthest_stage": "new",
            },
        ),
        (
            activities,
            {
                "kind": "meeting",
                "contact_id": 1,
                "description": "x",
                "occurred_at": "2026-12-01T10:00:00Z",
            },
        ),
        (activities, {"kind": "note", "description": "x", "occurred_at": "2026-12-01T10:00:00Z"}),
        (
            activities,
            {
                "kind": "note",
                "contact_id": 1,
                "deal_id": 1,
                "description": "x",
                "occurred_at": "2026-12-01T10:00:00Z",
            },
        ),
    ],
)
def test_the_tables_check_their_columns(engine, table, values):
    from datetime import date

    if "close_date" in values:
        values = {**values, "close_date": date.fromisoformat(values["close_date"])}
    with engine.begin() as conn:
        org = conn.execute(insert(organizations).values(name="Org")).inserted_primary_key[0]
        contact = conn.execute(
            insert(contacts).values(name="C", organization_id=org)
        ).inserted_primary_key[0]
        conn.execute(
            insert(deals).values(
                name="D",
                organization_id=org,
                stage="new",
                value=1,
                probability=10,
                close_date=date(2027, 1, 1),
                furthest_stage="new",
            )
        )
        assert contact == 1
    with pytest.raises(IntegrityError), engine.begin() as conn:
        conn.execute(insert(table).values(**values))
    with engine.begin() as conn:
        conn.execute(delete(organizations))


def test_saves_that_arrive_together_both_succeed(client, make_contact, log_activity):
    """Two requests that change data at the same moment queue for the database. With a plain BEGIN,
    one of them read first and then failed at once with "database is locked"."""
    contact = make_contact()
    first = log_activity(contact=contact, follow_up_date="2026-12-05")
    second = log_activity(contact=contact, follow_up_date="2026-12-06")
    together = threading.Barrier(2)

    def mark(activity_id: int, done: bool) -> int | str:
        together.wait()
        try:
            return client.patch(
                f"/api/activities/{activity_id}", json={"follow_up_done": done}
            ).status_code
        except OperationalError as error:  # the test client raises it rather than sending a 500
            return type(error).__name__

    results = []
    with ThreadPoolExecutor(max_workers=2) as pool:
        for round_ in range(30):
            done = round_ % 2 == 0
            pair = [pool.submit(mark, first["id"], done), pool.submit(mark, second["id"], done)]
            results += [future.result() for future in pair]
    assert results == [200] * 60


@pytest.mark.parametrize("host", ["127.0.0.1", "127.0.0.1:8000", "localhost", "localhost:5173"])
def test_requests_addressed_to_this_computer_are_answered(client, host):
    assert client.get("/api/health", headers={"Host": host}).status_code == 200


@pytest.mark.parametrize("host", ["attacker.example", "attacker.example:8000", "192.168.1.20"])
def test_requests_addressed_to_another_host_are_refused(client, host):
    """Q7: a web page that points its own name at 127.0.0.1 (DNS rebinding) still can't read the data."""
    assert client.get("/api/contacts", headers={"Host": host}).status_code == 400


def test_the_host_is_checked_before_the_sign_in(anonymous_client):
    """So a request to the wrong host learns nothing, not even that the API wants a token."""
    response = anonymous_client.get("/api/contacts", headers={"Host": "attacker.example"})
    assert response.status_code == 400
    assert "www-authenticate" not in response.headers


def test_against_supabase_on_this_computer_the_host_is_checked_too(engine, db_file):
    """`npm run live` (Q7)."""
    live = Setup(
        sign_in="supabase",
        database=db_file,
        local_only=True,
        supabase_url="https://abcd.supabase.example",
        publishable_key="sb_publishable_made-up",
    )
    app = create_app(live)
    with TestClient(app, base_url="http://127.0.0.1:8080") as client:
        assert client.get("/api/health").status_code == 200
        assert client.get("/api/health", headers={"Host": "attacker.example"}).status_code == 400
    app.state.engine.dispose()


def test_on_render_any_host_is_answered(engine, db_file):
    """Q7 asks for the host check only on a computer. Render's own health check may not send the
    onrender.com host (Risk 11)."""
    render = Setup(
        sign_in="supabase",
        database=db_file,
        local_only=False,
        supabase_url="https://abcd.supabase.example",
        publishable_key="sb_publishable_made-up",
    )
    app = create_app(render)
    with TestClient(app, base_url="https://accountable.onrender.com") as client:
        assert client.get("/api/health").status_code == 200
    app.state.engine.dispose()


def test_records_get_created_and_updated_times_in_utc(client, make_org):
    org = make_org()
    engine = make_engine(settings.local())
    with engine.connect() as conn:
        row = conn.execute(organizations.select().where(organizations.c.id == org["id"])).one()
    engine.dispose()
    assert row.created_at.endswith("Z") and row.updated_at.endswith("Z")
