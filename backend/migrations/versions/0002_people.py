"""People, and who added and who last changed each record (R25, 3.3).

Records already in the database get no one as who added or changed them.
"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"

RECORDS = ("organizations", "contacts", "deals", "activities")


def upgrade() -> None:
    op.create_table(
        "people",
        sa.Column("id", sa.Text, primary_key=True),
        sa.Column("email", sa.String(320), nullable=False),
        sa.Column("display_name", sa.Text),
        sa.Column("created_at", sa.String(20), nullable=False),
        sa.Column("updated_at", sa.String(20), nullable=False),
    )
    for table in RECORDS:
        # SQLite can't add a foreign key with ALTER, so batch mode copies the table there, which
        # migrate.py makes safe for the rows that point at it (Risk 1). On Postgres, it's a plain
        # ALTER TABLE (Risk 2).
        with op.batch_alter_table(table) as batch:
            for column in ("created_by", "updated_by"):
                person = sa.ForeignKey("people.id", name=f"fk_{table}_{column}")
                batch.add_column(sa.Column(column, sa.Text, person))
                batch.create_index(f"ix_{table}_{column}", [column])
