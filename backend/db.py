"""The engine, the four tables, and one transaction per request."""

from collections.abc import Iterator
from typing import Annotated
from datetime import datetime, timezone
from pathlib import Path

from fastapi import Depends, HTTPException, Request
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Connection,
    Date,
    Engine,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    TypeDecorator,
    and_,
    column,
    create_engine,
    event,
    false,
    or_,
)

STAGES = ("new", "qualified", "proposal", "negotiation", "won", "lost")
FURTHEST_STAGES = ("new", "qualified", "proposal", "negotiation", "won")
STATUSES = ("lead", "qualified", "customer")
KINDS = ("note", "call", "email", "stage_change", "became_customer")

TIMESTAMP_FORMAT = "%Y-%m-%dT%H:%M:%SZ"


def utcnow() -> str:
    """Now, in UTC, as ISO 8601 with a Z, to the second."""
    return datetime.now(timezone.utc).strftime(TIMESTAMP_FORMAT)


def to_utc_text(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).strftime(TIMESTAMP_FORMAT)


class UTCTimestamp(TypeDecorator):
    """A UTC time stored as text such as 2026-12-03T17:15:00Z, so it sorts in time order."""

    impl = String(20)
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None or isinstance(value, str):
            return value
        return to_utc_text(value)

    def process_result_value(self, value, dialect):
        return value


def _timestamps() -> list[Column]:
    return [
        Column("created_at", UTCTimestamp, nullable=False, default=utcnow),
        Column("updated_at", UTCTimestamp, nullable=False, default=utcnow, onupdate=utcnow),
    ]


metadata = MetaData()

organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(200), nullable=False),
    Column("website", String(500)),
    Column("industry", String(200)),
    Column("notes", Text),
    *_timestamps(),
)

contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(200), nullable=False),
    Column("email", String(320)),
    Column("phone", String(100)),
    Column("job_title", String(200)),
    Column(
        "organization_id",
        Integer,
        ForeignKey("organizations.id", ondelete="SET NULL"),
        index=True,
    ),
    Column("status", String(20), nullable=False, default="lead"),
    *_timestamps(),
    CheckConstraint(column("status").in_(STATUSES), name="contact_status"),
)

deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(200), nullable=False),
    Column(
        "organization_id",
        Integer,
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    ),
    Column(
        "main_contact_id",
        Integer,
        ForeignKey("contacts.id", ondelete="SET NULL"),
        index=True,
    ),
    Column("stage", String(20), nullable=False),
    Column("value", Integer, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", Date, nullable=False),
    Column("position", Integer, nullable=False, default=0),
    Column("furthest_stage", String(20), nullable=False),
    *_timestamps(),
    CheckConstraint(column("stage").in_(STAGES), name="deal_stage"),
    CheckConstraint(column("furthest_stage").in_(FURTHEST_STAGES), name="deal_furthest_stage"),
    CheckConstraint(and_(column("value") >= 0, column("value") <= 100_000_000), name="deal_value"),
    CheckConstraint(
        and_(column("probability") >= 0, column("probability") <= 100), name="deal_probability"
    ),
    Index("ix_deals_stage_position", "stage", "position"),
    Index("ix_deals_close_date", "close_date"),
)

activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("kind", String(20), nullable=False),
    Column(
        "contact_id",
        Integer,
        ForeignKey("contacts.id", ondelete="CASCADE"),
        index=True,
    ),
    Column(
        "deal_id",
        Integer,
        ForeignKey("deals.id", ondelete="CASCADE"),
        index=True,
    ),
    Column("description", Text, nullable=False),
    Column("occurred_at", UTCTimestamp, nullable=False),
    Column("follow_up_date", Date),
    Column("follow_up_done", Boolean, nullable=False, default=False, server_default=false()),
    Column("from_stage", String(20)),
    Column("to_stage", String(20)),
    *_timestamps(),
    CheckConstraint(column("kind").in_(KINDS), name="activity_kind"),
    CheckConstraint(
        or_(
            and_(column("contact_id").is_not(None), column("deal_id").is_(None)),
            and_(column("contact_id").is_(None), column("deal_id").is_not(None)),
        ),
        name="activity_one_record",
    ),
    Index("ix_activities_occurred_at", "occurred_at"),
    Index("ix_activities_follow_up_date", "follow_up_date"),
)


def make_engine(path: Path | str) -> Engine:
    """SQLite with foreign keys on, WAL, and a 5-second busy timeout on every connection.

    Makes the database's folder if it isn't there yet, such as data/ on the first start.
    """
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(
        f"sqlite:///{Path(path).as_posix()}",
        connect_args={"check_same_thread": False, "timeout": 5},
    )

    @event.listens_for(engine, "connect")
    def _on_connect(dbapi_connection, _record):
        # Let SQLAlchemy's "begin" below start each transaction, so DDL is transactional too.
        dbapi_connection.isolation_level = None
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.execute("PRAGMA busy_timeout=5000")
        cursor.close()

    @event.listens_for(engine, "begin")
    def _on_begin(conn):
        # A transaction that will write takes the write lock up front. With a plain BEGIN it reads
        # first, and SQLite can't turn that read into a write once another connection has written
        # in between: it fails at once with "database is locked", whatever the busy timeout.
        immediate = conn.get_execution_options().get(WRITES, False)
        conn.exec_driver_sql("BEGIN IMMEDIATE" if immediate else "BEGIN")

    return engine


# The execution option that starts a connection's transactions with BEGIN IMMEDIATE.
WRITES = "accountable_writes"

READ_METHODS = ("GET", "HEAD", "OPTIONS")


def get_conn(request: Request) -> Iterator[Connection]:
    """One connection inside one transaction for each request. Commits if the route returns.

    A request that changes data takes the write lock as its transaction starts, so two at once
    queue for up to the busy timeout instead of one failing. Reads don't, so the burst of reloads
    after a save still runs side by side.
    """
    with request.app.state.engine.connect() as conn:
        conn.execution_options(**{WRITES: request.method not in READ_METHODS})
        with conn.begin():
            yield conn


# The commit runs before the response is sent, so the next request always sees the change.
Conn = Annotated[Connection, Depends(get_conn, scope="function")]


def require(conn: Connection, table: Table, record_id: int, what: str):
    """The row, or a 404 that names the kind of record."""
    row = conn.execute(table.select().where(table.c.id == record_id)).first()
    if row is None:
        raise HTTPException(status_code=404, detail=f"{what} not found.")
    return row
