"""What only Postgres runs, checked as the SQL it would send, since no test reaches a Postgres
server (Risk 16). The rest is checked by hand with `npm run live`."""

import re

import pytest
from sqlalchemy import event
from sqlalchemy.dialects import postgresql
from sqlalchemy.pool import QueuePool

from backend import migrate, settings
from backend.api.dashboard import WEIGHTED_VALUE
from backend.db import WRITE_LOCK, WRITES, make_engine, metadata, take_the_write_lock
from backend.settings import Setup

LOCK_ID = 20_261_203


@pytest.fixture(scope="module")
def postgres_sql() -> str:
    """Every migration, as the SQL Alembic would send to a new Postgres database."""
    return migrate.sql_for("postgresql")


def test_row_level_security_is_on_for_every_table_the_migrations_make(postgres_sql):
    """Q10: so Supabase's Data API, which anyone with the publishable key can call, reaches none
    of them. No policies, so it reads and changes nothing."""
    made = re.findall(r"^CREATE TABLE (\w+) ", postgres_sql, re.MULTILINE)
    secured = re.findall(
        r"^ALTER TABLE (\w+) ENABLE ROW LEVEL SECURITY;$", postgres_sql, re.MULTILINE
    )
    assert sorted(made) == sorted([*metadata.tables, "alembic_version"])
    assert len(made) == 6
    assert sorted(secured) == sorted(made)
    assert "POLICY" not in postgres_sql


def test_the_new_columns_are_added_in_place_on_postgres(postgres_sql):
    """Risk 2: batch mode copies the tables only on SQLite. On Postgres it's a plain ALTER."""
    assert "ALTER TABLE deals ADD COLUMN created_by TEXT;" in postgres_sql
    assert (
        "ALTER TABLE deals ADD CONSTRAINT fk_deals_created_by FOREIGN KEY(created_by) "
        "REFERENCES people (id);"
    ) in postgres_sql
    assert "_alembic_tmp" not in postgres_sql and "DROP TABLE" not in postgres_sql


def test_the_write_lock_is_an_advisory_lock_that_ends_with_its_transaction():
    sql = WRITE_LOCK.compile(dialect=postgresql.dialect(), compile_kwargs={"literal_binds": True})
    assert str(sql).startswith(f"SELECT pg_advisory_xact_lock({LOCK_ID})")


def test_expected_revenue_multiplies_in_bigint_so_a_large_deal_cant_overflow():
    """A $100,000,000 deal at 100% is 10,000,000,000, past what a Postgres INTEGER holds, so
    value x probability as two INTEGERs would fail the whole dashboard. SQLite never overflows."""
    sql = str(WEIGHTED_VALUE.compile(dialect=postgresql.dialect()))
    assert sql == "CAST(deals.value AS BIGINT) * deals.probability"


def test_the_postgres_engine_is_small_and_takes_the_write_lock_as_a_transaction_begins():
    """Risk 10: Supabase's session pooler limits connections and drops idle ones, so the pool is
    3 connections plus 2 more at a busy moment, each checked before use. Making the engine connects
    to nothing."""
    supabase = Setup(
        sign_in="supabase",
        database="postgresql+psycopg://user:password@pooler.supabase.example:5432/postgres",
        local_only=False,
    )
    engine = make_engine(supabase)
    assert engine.dialect.driver == "psycopg"
    pool = engine.pool
    assert isinstance(pool, QueuePool)
    assert (pool.size(), pool._max_overflow, pool._pre_ping) == (3, 2, True)
    assert event.contains(engine, "begin", take_the_write_lock)
    engine.dispose()


@pytest.fixture
def locks_taken(db_file):
    """A SQLite engine that begins each transaction as the Postgres engine does, with
    pg_advisory_xact_lock stood in by a function that notes each lock taken."""
    engine = make_engine(settings.local())
    taken: list[int] = []
    event.listen(
        engine,
        "connect",
        lambda dbapi_connection, _record: dbapi_connection.create_function(
            "pg_advisory_xact_lock", 1, taken.append
        ),
    )
    event.listen(engine, "begin", take_the_write_lock)
    yield engine, taken
    engine.dispose()


def test_a_transaction_that_will_write_takes_the_lock_and_a_read_doesnt(locks_taken):
    """3.1: saves take turns, reads run side by side. Anything that writes outside a request, such
    as adding a person (Risk 5), opens its transaction this way too."""
    engine, taken = locks_taken
    with engine.connect() as conn, conn.begin():
        pass
    assert taken == []
    with engine.connect() as conn:
        conn.execution_options(**{WRITES: True})
        with conn.begin():
            assert taken == [LOCK_ID]  # as the transaction starts, before anything in it


def test_the_migrations_take_the_lock_so_two_starting_copies_take_turns(locks_taken):
    """Risk 19: a Render deploy can start a second copy while the first is still running."""
    engine, taken = locks_taken
    migrate.bring_up_to_date(engine)
    assert taken == [LOCK_ID]


def test_a_save_takes_the_lock_and_loading_a_page_doesnt(client):
    engine = client.app.state.engine
    taken: list[int] = []
    engine.dispose()  # the connections made from now on get the stand-in for the lock
    event.listen(
        engine,
        "connect",
        lambda dbapi_connection, _record: dbapi_connection.create_function(
            "pg_advisory_xact_lock", 1, taken.append
        ),
    )
    event.listen(engine, "begin", take_the_write_lock)
    client.get("/api/organizations")  # the first request adds Priya Shah to people, a write
    taken.clear()

    assert client.get("/api/organizations").status_code == 200
    assert taken == []
    assert client.post("/api/organizations", json={"name": "Harbor Health"}).status_code == 201
    assert taken == [LOCK_ID]
