"""Row level security, with no policies, on every table the app makes, on Postgres only (Q10).

Supabase's Data API, which anyone with the publishable key can call, then can't read or change
them. The backend connects as the tables' owner, which row level security doesn't limit. A later
migration that adds a table turns it on for that table too.

SQLAlchemy has no construct for this, so it's SQL text, like SQLite's PRAGMAs (3.3).
"""

from alembic import op

revision = "0003"
down_revision = "0002"

TABLES = ("people", "organizations", "contacts", "deals", "activities", "alembic_version")


def upgrade() -> None:
    if op.get_context().dialect.name != "postgresql":
        return
    for table in TABLES:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
