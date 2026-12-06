"""Timeline queries for a deal, a contact and an organization (R18 to R21)."""

from typing import Any

from sqlalchemy import Connection, Select, or_, select

from backend import who
from backend.db import activities, contacts, deals


def entries_query() -> Select:
    """Entries with the contact or deal each is on, and who added and last changed it (R25)."""
    contact = contacts.alias("entry_contact")
    deal = deals.alias("entry_deal")
    entries = select(
        activities.c.id,
        activities.c.kind,
        activities.c.description,
        activities.c.occurred_at,
        activities.c.follow_up_date,
        activities.c.follow_up_done,
        activities.c.from_stage,
        activities.c.to_stage,
        contact.c.id.label("contact_id"),
        contact.c.name.label("contact_name"),
        deal.c.id.label("deal_id"),
        deal.c.name.label("deal_name"),
    ).select_from(
        activities.outerjoin(contact, activities.c.contact_id == contact.c.id).outerjoin(
            deal, activities.c.deal_id == deal.c.id
        )
    )
    return who.with_people(entries, activities)


NEWEST_FIRST = (activities.c.occurred_at.desc(), activities.c.id.desc())


def entry(row: Any) -> dict[str, Any]:
    """One timeline entry, naming the contact or deal it's on, and who added it."""
    return {
        "id": row.id,
        "kind": row.kind,
        "description": row.description,
        "occurred_at": row.occurred_at,
        "follow_up_date": row.follow_up_date,
        "follow_up_done": bool(row.follow_up_done),
        "contact": {"id": row.contact_id, "name": row.contact_name} if row.contact_id else None,
        "deal": {"id": row.deal_id, "name": row.deal_name} if row.deal_id else None,
        "from_stage": row.from_stage,
        "to_stage": row.to_stage,
        **who.stamps(row),
    }


def run(conn: Connection, query: Select) -> list[dict[str, Any]]:
    return [entry(r) for r in conn.execute(query)]


def for_deal(conn: Connection, deal_id: int) -> list[dict[str, Any]]:
    """R18."""
    return run(conn, entries_query().where(activities.c.deal_id == deal_id).order_by(*NEWEST_FIRST))


def for_contact(conn: Connection, contact_id: int) -> list[dict[str, Any]]:
    """R19: their own activity, plus the deals where they're the current main contact."""
    their_deals = select(deals.c.id).where(deals.c.main_contact_id == contact_id)
    query = entries_query().where(
        or_(activities.c.contact_id == contact_id, activities.c.deal_id.in_(their_deals))
    )
    return run(conn, query.order_by(*NEWEST_FIRST))


def for_organization(conn: Connection, organization_id: int) -> list[dict[str, Any]]:
    """R20: activity on its contacts and its deals."""
    its_contacts = select(contacts.c.id).where(contacts.c.organization_id == organization_id)
    its_deals = select(deals.c.id).where(deals.c.organization_id == organization_id)
    query = entries_query().where(
        or_(activities.c.contact_id.in_(its_contacts), activities.c.deal_id.in_(its_deals))
    )
    return run(conn, query.order_by(*NEWEST_FIRST))
