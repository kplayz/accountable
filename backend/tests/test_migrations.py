"""3.3: the migrations bring a new database, and one made before them, up to date as the backend
starts, and keep every row (Risk 1)."""

import sqlite3
from datetime import date
from pathlib import Path

import pytest
from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from sqlalchemy import Engine, delete, event, func, select

from backend import migrate, settings
from backend.db import activities, contacts, deals, make_engine, metadata, organizations, people

TODAY = date(2026, 12, 3)

# The tables exactly as `main` made them before migrations, as data/accountable.db has them.
MAIN_TABLES = """
CREATE TABLE organizations (
    id INTEGER NOT NULL,
    name VARCHAR(200) NOT NULL,
    website VARCHAR(500),
    industry VARCHAR(200),
    notes TEXT,
    created_at VARCHAR(20) NOT NULL,
    updated_at VARCHAR(20) NOT NULL,
    PRIMARY KEY (id)
);
CREATE TABLE contacts (
    id INTEGER NOT NULL,
    name VARCHAR(200) NOT NULL,
    email VARCHAR(320),
    phone VARCHAR(100),
    job_title VARCHAR(200),
    organization_id INTEGER,
    status VARCHAR(20) NOT NULL,
    created_at VARCHAR(20) NOT NULL,
    updated_at VARCHAR(20) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT contact_status CHECK (status IN ('lead', 'qualified', 'customer')),
    FOREIGN KEY(organization_id) REFERENCES organizations (id) ON DELETE SET NULL
);
CREATE INDEX ix_contacts_organization_id ON contacts (organization_id);
CREATE TABLE deals (
    id INTEGER NOT NULL,
    name VARCHAR(200) NOT NULL,
    organization_id INTEGER NOT NULL,
    main_contact_id INTEGER,
    stage VARCHAR(20) NOT NULL,
    value INTEGER NOT NULL,
    probability INTEGER NOT NULL,
    close_date DATE NOT NULL,
    position INTEGER NOT NULL,
    furthest_stage VARCHAR(20) NOT NULL,
    created_at VARCHAR(20) NOT NULL,
    updated_at VARCHAR(20) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT deal_stage CHECK (stage IN ('new', 'qualified', 'proposal', 'negotiation', 'won', 'lost')),
    CONSTRAINT deal_furthest_stage CHECK (furthest_stage IN ('new', 'qualified', 'proposal', 'negotiation', 'won')),
    CONSTRAINT deal_value CHECK (value >= 0 AND value <= 100000000),
    CONSTRAINT deal_probability CHECK (probability >= 0 AND probability <= 100),
    FOREIGN KEY(organization_id) REFERENCES organizations (id) ON DELETE CASCADE,
    FOREIGN KEY(main_contact_id) REFERENCES contacts (id) ON DELETE SET NULL
);
CREATE INDEX ix_deals_organization_id ON deals (organization_id);
CREATE INDEX ix_deals_close_date ON deals (close_date);
CREATE INDEX ix_deals_main_contact_id ON deals (main_contact_id);
CREATE INDEX ix_deals_stage_position ON deals (stage, position);
CREATE TABLE activities (
    id INTEGER NOT NULL,
    kind VARCHAR(20) NOT NULL,
    contact_id INTEGER,
    deal_id INTEGER,
    description TEXT NOT NULL,
    occurred_at VARCHAR(20) NOT NULL,
    follow_up_date DATE,
    follow_up_done BOOLEAN DEFAULT 0 NOT NULL,
    from_stage VARCHAR(20),
    to_stage VARCHAR(20),
    created_at VARCHAR(20) NOT NULL,
    updated_at VARCHAR(20) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT activity_kind CHECK (kind IN ('note', 'call', 'email', 'stage_change', 'became_customer')),
    CONSTRAINT activity_one_record CHECK (contact_id IS NOT NULL AND deal_id IS NULL OR contact_id IS NULL AND deal_id IS NOT NULL),
    FOREIGN KEY(contact_id) REFERENCES contacts (id) ON DELETE CASCADE,
    FOREIGN KEY(deal_id) REFERENCES deals (id) ON DELETE CASCADE
);
CREATE INDEX ix_activities_contact_id ON activities (contact_id);
CREATE INDEX ix_activities_follow_up_date ON activities (follow_up_date);
CREATE INDEX ix_activities_occurred_at ON activities (occurred_at);
CREATE INDEX ix_activities_deal_id ON activities (deal_id);
"""

# Rows that point at each other, so a table copied the wrong way would lose some (Risk 1).
MAIN_ROWS = """
INSERT INTO organizations VALUES
    (1, 'Harbor Health', 'https://harborhealth.example', 'Healthcare', 'Eight sites',
     '2026-01-05T10:00:00Z', '2026-02-01T09:30:00Z'),
    (2, 'Larkspur Retail', NULL, 'Retail', NULL, '2026-01-06T10:00:00Z', '2026-01-06T10:00:00Z');
INSERT INTO contacts VALUES
    (1, 'Dana Reyes', 'dana@harborhealth.example', '(206) 555-0100', 'Head of Digital', 1,
     'customer', '2026-01-07T10:00:00Z', '2026-03-01T10:00:00Z'),
    (2, 'Mira Solberg', NULL, NULL, 'Freelance designer', NULL, 'lead',
     '2026-01-08T10:00:00Z', '2026-01-08T10:00:00Z');
INSERT INTO deals VALUES
    (1, 'Website rebuild', 1, 1, 'proposal', 85000, 50, '2027-01-15', 0, 'proposal',
     '2026-02-01T10:00:00Z', '2026-02-10T10:00:00Z'),
    (2, 'Ecommerce replatform', 2, NULL, 'won', 120000, 100, '2026-11-20', 0, 'won',
     '2026-03-01T10:00:00Z', '2026-11-20T10:00:00Z');
INSERT INTO activities VALUES
    (1, 'call', 1, NULL, 'Talked through phase two', '2026-11-30T15:00:00Z', '2026-12-05', 0,
     NULL, NULL, '2026-11-30T15:00:00Z', '2026-11-30T15:00:00Z'),
    (2, 'stage_change', NULL, 1, 'Moved from New to Proposal', '2026-02-10T10:00:00Z', NULL, 0,
     'new', 'proposal', '2026-02-10T10:00:00Z', '2026-02-10T10:00:00Z'),
    (3, 'note', NULL, 2, 'Signed', '2026-11-20T10:00:00Z', NULL, 0, NULL, NULL,
     '2026-11-20T10:00:00Z', '2026-11-20T10:00:00Z');
"""

RECORDS = ("organizations", "contacts", "deals", "activities")


def make_main_database(path: Path, rows: str = MAIN_ROWS) -> None:
    """A database made by `main`, before migrations existed, with some rows in it."""
    con = sqlite3.connect(path)
    con.executescript(MAIN_TABLES + rows)
    con.close()


def contents(path: Path) -> dict[str, list]:
    """Every table's definition and rows, straight from the file."""
    con = sqlite3.connect(path)
    found = {
        name: [sql, con.execute(f"SELECT * FROM {name} ORDER BY rowid").fetchall()]
        for name, sql in con.execute(
            "SELECT name, sql FROM sqlite_master WHERE type = 'table' ORDER BY name"
        )
    }
    found["indexes"] = con.execute(
        "SELECT name, sql FROM sqlite_master WHERE type = 'index' ORDER BY name"
    ).fetchall()
    con.close()
    return found


def main_rows(path: Path) -> dict[str, list]:
    """The rows of main's four tables, in main's columns only."""
    con = sqlite3.connect(path)
    found = {}
    for table in RECORDS:
        columns = [row[1] for row in con.execute(f"PRAGMA table_info({table})")]
        main_columns = [c for c in columns if c not in ("created_by", "updated_by")]
        found[table] = con.execute(
            f"SELECT {', '.join(main_columns)} FROM {table} ORDER BY id"
        ).fetchall()
    con.close()
    return found


def differences_from_db_py(engine: Engine) -> list:
    """What Alembic sees as different between the database and the tables in db.py."""
    with engine.connect() as conn:
        context = MigrationContext.configure(
            conn, opts={"compare_type": True, "compare_server_default": True}
        )
        return compare_metadata(context, metadata)


def current_revision(engine: Engine) -> str | None:
    with engine.connect() as conn:
        return MigrationContext.configure(conn).get_current_revision()


@pytest.fixture
def db_engine(db_file: Path):
    """An engine on the test's own database file, which doesn't exist yet."""
    eng = make_engine(settings.local())
    yield eng
    eng.dispose()


def test_a_new_database_gets_every_table_and_the_sample_data_in_one_transaction(db_engine):
    commits = []
    event.listen(db_engine, "commit", lambda _conn: commits.append(True))

    migrate.bring_up_to_date(db_engine, sample_data_on=TODAY)

    assert commits == [True]
    assert differences_from_db_py(db_engine) == []
    assert current_revision(db_engine) == migrate.scripts().get_current_head()
    with db_engine.connect() as conn:
        assert conn.execute(select(func.count()).select_from(organizations)).scalar() == 30
        assert conn.execute(select(func.count()).select_from(deals)).scalar() == 70


def test_a_database_from_before_migrations_keeps_every_row(db_file, db_engine):
    make_main_database(db_file)
    before = main_rows(db_file)

    migrate.bring_up_to_date(db_engine, sample_data_on=TODAY)

    assert main_rows(db_file) == before  # and no sample data, since it isn't a new database
    assert differences_from_db_py(db_engine) == []
    assert current_revision(db_engine) == migrate.scripts().get_current_head()
    with db_engine.connect() as conn:
        assert conn.execute(select(people)).all() == []
        for table in (organizations, contacts, deals, activities):
            stamps = conn.execute(select(table.c.created_by, table.c.updated_by)).all()
            assert stamps and all(stamp == (None, None) for stamp in stamps), table.name
        assert conn.exec_driver_sql("PRAGMA foreign_key_check").all() == []


def test_the_cascades_still_work_after_the_tables_are_copied(db_file, db_engine):
    """Risk 1: the copy that adds the new columns keeps each table's foreign keys and their deletes."""
    make_main_database(db_file)
    migrate.bring_up_to_date(db_engine)

    with db_engine.begin() as conn:
        conn.execute(delete(organizations).where(organizations.c.id == 1))
    with db_engine.connect() as conn:
        assert conn.execute(select(deals.c.name)).scalars().all() == ["Ecommerce replatform"]
        # The call on Dana Reyes stays, the stage move on her deal goes.
        assert conn.execute(select(activities.c.id).order_by("id")).scalars().all() == [1, 3]
        assert conn.execute(select(contacts.c.organization_id)).scalars().all() == [None, None]


@pytest.mark.parametrize("start", ["new", "from before migrations"])
def test_running_the_migrations_again_changes_nothing(db_file, db_engine, start):
    if start == "from before migrations":
        make_main_database(db_file)
    migrate.bring_up_to_date(db_engine, sample_data_on=TODAY)
    db_engine.dispose()  # so the file holds every change
    once = contents(db_file)

    migrate.bring_up_to_date(db_engine, sample_data_on=TODAY)
    db_engine.dispose()

    assert contents(db_file) == once


def test_a_new_database_whose_first_start_fails_halfway_is_left_empty(
    db_file, db_engine, monkeypatch
):
    import backend.seed

    def stops_halfway(conn, today):
        conn.execute(organizations.insert().values(name="Half loaded"))
        raise RuntimeError("stopped while loading the sample data")

    monkeypatch.setattr(backend.seed, "build", stops_halfway)
    with pytest.raises(RuntimeError, match="stopped while loading"):
        migrate.bring_up_to_date(db_engine, sample_data_on=TODAY)

    db_engine.dispose()
    assert contents(db_file) == {"indexes": []}


def test_a_migration_that_would_leave_rows_pointing_nowhere_changes_nothing(db_file, db_engine):
    """Before it commits, the migration checks that no row points at a row that isn't there. A
    deal saved with foreign keys off, pointing at an organization that's gone, stops it."""
    make_main_database(
        db_file,
        MAIN_ROWS
        + "INSERT INTO deals VALUES (3, 'Orphan', 99, NULL, 'new', 1000, 10, '2027-01-01', 1, "
        "'new', '2026-01-01T10:00:00Z', '2026-01-01T10:00:00Z');",
    )
    before = contents(db_file)

    with pytest.raises(RuntimeError, match="in deals would point at rows that aren't there"):
        migrate.bring_up_to_date(db_engine, sample_data_on=TODAY)

    db_engine.dispose()
    assert contents(db_file) == before


@pytest.mark.parametrize("ends", ["committed", "refused"])
def test_foreign_keys_are_on_again_once_the_migrations_end(db_file, db_engine, ends):
    """The migrations switch them off for their own connection, which then goes back to the pool
    for the app's requests."""
    if ends == "refused":
        make_main_database(db_file, MAIN_ROWS + "UPDATE contacts SET organization_id = 99;")
    try:
        migrate.bring_up_to_date(db_engine)
    except RuntimeError:
        assert ends == "refused"
    for _ in range(2):
        with db_engine.connect() as conn:
            assert conn.exec_driver_sql("PRAGMA foreign_keys").scalar() == 1
