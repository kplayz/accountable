"""The four tables as they were before migrations existed, written out in full.

A database made before migrations already has exactly these, so migrate.py stamps it with this
revision instead of running it. Like every migration, this one stays as it is once released.
"""

import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None


def upgrade() -> None:
    op.create_table(
        "organizations",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("website", sa.String(500)),
        sa.Column("industry", sa.String(200)),
        sa.Column("notes", sa.Text),
        sa.Column("created_at", sa.String(20), nullable=False),
        sa.Column("updated_at", sa.String(20), nullable=False),
    )

    op.create_table(
        "contacts",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("email", sa.String(320)),
        sa.Column("phone", sa.String(100)),
        sa.Column("job_title", sa.String(200)),
        sa.Column(
            "organization_id", sa.Integer, sa.ForeignKey("organizations.id", ondelete="SET NULL")
        ),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("created_at", sa.String(20), nullable=False),
        sa.Column("updated_at", sa.String(20), nullable=False),
        sa.CheckConstraint(
            sa.column("status").in_(("lead", "qualified", "customer")), name="contact_status"
        ),
    )
    op.create_index("ix_contacts_organization_id", "contacts", ["organization_id"])

    op.create_table(
        "deals",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column(
            "organization_id",
            sa.Integer,
            sa.ForeignKey("organizations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("main_contact_id", sa.Integer, sa.ForeignKey("contacts.id", ondelete="SET NULL")),
        sa.Column("stage", sa.String(20), nullable=False),
        sa.Column("value", sa.Integer, nullable=False),
        sa.Column("probability", sa.Integer, nullable=False),
        sa.Column("close_date", sa.Date, nullable=False),
        sa.Column("position", sa.Integer, nullable=False),
        sa.Column("furthest_stage", sa.String(20), nullable=False),
        sa.Column("created_at", sa.String(20), nullable=False),
        sa.Column("updated_at", sa.String(20), nullable=False),
        sa.CheckConstraint(
            sa.column("stage").in_(("new", "qualified", "proposal", "negotiation", "won", "lost")),
            name="deal_stage",
        ),
        sa.CheckConstraint(
            sa.column("furthest_stage").in_(("new", "qualified", "proposal", "negotiation", "won")),
            name="deal_furthest_stage",
        ),
        sa.CheckConstraint(
            sa.and_(sa.column("value") >= 0, sa.column("value") <= 100_000_000),
            name="deal_value",
        ),
        sa.CheckConstraint(
            sa.and_(sa.column("probability") >= 0, sa.column("probability") <= 100),
            name="deal_probability",
        ),
    )
    op.create_index("ix_deals_organization_id", "deals", ["organization_id"])
    op.create_index("ix_deals_close_date", "deals", ["close_date"])
    op.create_index("ix_deals_main_contact_id", "deals", ["main_contact_id"])
    op.create_index("ix_deals_stage_position", "deals", ["stage", "position"])

    op.create_table(
        "activities",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("contact_id", sa.Integer, sa.ForeignKey("contacts.id", ondelete="CASCADE")),
        sa.Column("deal_id", sa.Integer, sa.ForeignKey("deals.id", ondelete="CASCADE")),
        sa.Column("description", sa.Text, nullable=False),
        sa.Column("occurred_at", sa.String(20), nullable=False),
        sa.Column("follow_up_date", sa.Date),
        sa.Column("follow_up_done", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("from_stage", sa.String(20)),
        sa.Column("to_stage", sa.String(20)),
        sa.Column("created_at", sa.String(20), nullable=False),
        sa.Column("updated_at", sa.String(20), nullable=False),
        sa.CheckConstraint(
            sa.column("kind").in_(("note", "call", "email", "stage_change", "became_customer")),
            name="activity_kind",
        ),
        sa.CheckConstraint(
            sa.or_(
                sa.and_(sa.column("contact_id").is_not(None), sa.column("deal_id").is_(None)),
                sa.and_(sa.column("contact_id").is_(None), sa.column("deal_id").is_not(None)),
            ),
            name="activity_one_record",
        ),
    )
    op.create_index("ix_activities_contact_id", "activities", ["contact_id"])
    op.create_index("ix_activities_follow_up_date", "activities", ["follow_up_date"])
    op.create_index("ix_activities_occurred_at", "activities", ["occurred_at"])
    op.create_index("ix_activities_deal_id", "activities", ["deal_id"])
