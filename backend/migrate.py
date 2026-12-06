"""Brings a database up to date as the backend starts (3.1, 3.3)."""

import io
from collections.abc import Callable, Generator, Iterable
from contextlib import contextmanager
from datetime import date
from functools import cache
from pathlib import Path
from typing import Any

from alembic.config import Config
from alembic.runtime.environment import EnvironmentContext
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import Connection, Engine, MetaData, inspect

from backend.db import WRITES

MIGRATIONS = Path(__file__).parent / "migrations"
# A database made before migrations existed has exactly the tables this one makes.
BEFORE_MIGRATIONS = "0001"


@cache
def scripts() -> ScriptDirectory:
    """Alembic's scripts, loaded once per process, since every test makes a database (Risk 15)."""
    return ScriptDirectory(str(MIGRATIONS))


def bring_up_to_date(engine: Engine, sample_data_on: date | None = None) -> None:
    """Run the migrations the database hasn't had yet, in one transaction.

    A new database, one with no organizations table, also gets the sample data for that day in the
    same transaction, so a first start that stops halfway leaves nothing behind. It never decides
    by whether the tables are empty, so a team that deletes everything doesn't get the sample data
    back. With no day, as for the tests' own databases, a new database gets only the tables.
    """
    with changing_tables(engine) as conn:
        is_new = not inspect(conn).has_table("organizations")
        upgrade(conn)
        if is_new and sample_data_on:
            from backend.seed import build  # the seed starts over through this module

            build(conn, sample_data_on)


@contextmanager
def changing_tables(engine: Engine) -> Generator[Connection]:
    """One transaction for changing the tables, under the write lock, so two copies of the app
    starting at once take turns and the second finds nothing left to do (Risk 19).

    On SQLite, a migration that adds a foreign key copies the table and drops the old one, and with
    foreign keys on, the drop deletes every row that points at it (Risk 1). So they're off until
    the transaction ends. They're switched before it starts, since SQLite ignores the switch inside
    one. It commits only if no row points at a row that isn't there.
    """
    with engine.connect() as conn:
        conn.execution_options(**{WRITES: True})
        if conn.dialect.name != "sqlite":
            with conn.begin():
                yield conn
            return
        _foreign_keys(conn, on=False)
        try:
            with conn.begin():
                yield conn
                _refuse_dangling_rows(conn)
        finally:
            _foreign_keys(conn, on=True)


def upgrade(conn: Connection) -> None:
    """Run the migrations the database hasn't had yet, on this connection, in its transaction.

    A database from before migrations has the tables but no record of migrations, so it's recorded
    as having had the first one, then the rest run.
    """
    tables = set(inspect(conn).get_table_names())
    if "organizations" in tables and "alembic_version" not in tables:
        MigrationContext.configure(conn).stamp(scripts(), BEFORE_MIGRATIONS)
    _run(_to_head, connection=conn)


def start_over(conn: Connection) -> None:
    """Drop every table, the record of migrations included, then run every migration."""
    everything = MetaData()
    everything.reflect(conn)
    everything.drop_all(conn)
    upgrade(conn)


def sql_for(dialect_name: str) -> str:
    """The SQL every migration would send to a new database of that kind, without one (Risk 16)."""
    out = io.StringIO()
    _run(_to_head, as_sql=True, dialect_name=dialect_name, output_buffer=out)
    return out.getvalue()


def _to_head(current: Any, _context: MigrationContext) -> Iterable[Any]:
    return scripts()._upgrade_revs("head", current)


def _run(
    fn: Callable[..., Iterable[Any]],
    as_sql: bool = False,
    output_buffer: io.StringIO | None = None,
    **attributes: Any,
) -> None:
    """Runs env.py, which hands the migrations `fn` chooses to Alembic. env.py reads the
    attributes: the connection, or for SQL text, the dialect's name."""
    config = Config(output_buffer=output_buffer)
    config.attributes.update(attributes)
    with EnvironmentContext(config, scripts(), fn=fn, as_sql=as_sql):
        scripts().run_env()


def _foreign_keys(conn: Connection, on: bool) -> None:
    # Straight to the driver: through SQLAlchemy, the statement would start the transaction first.
    cursor = conn.connection.cursor()
    cursor.execute(f"PRAGMA foreign_keys={'ON' if on else 'OFF'}")
    cursor.close()


def _refuse_dangling_rows(conn: Connection) -> None:
    dangling = conn.exec_driver_sql("PRAGMA foreign_key_check").all()
    if dangling:
        tables = ", ".join(sorted({row[0] for row in dangling}))
        raise RuntimeError(
            f"Nothing was changed: {len(dangling)} rows in {tables} would point at rows that "
            "aren't there."
        )
