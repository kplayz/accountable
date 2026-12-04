"""The rules in spec 2.2 that aren't plain database cascades."""

from typing import Any, Literal

from sqlalchemy import Connection, bindparam, func, insert, select, update

from backend.db import activities, contacts, deals, utcnow
from backend.schemas import field_error

STAGES = ("new", "qualified", "proposal", "negotiation", "won", "lost")
OPEN_STAGES = ("new", "qualified", "proposal", "negotiation")
FURTHEST_ORDER = ("new", "qualified", "proposal", "negotiation", "won")
USUAL_PROBABILITY = {
    "new": 10,
    "qualified": 25,
    "proposal": 50,
    "negotiation": 75,
    "won": 100,
    "lost": 0,
}
STAGE_NAMES = {
    "new": "New",
    "qualified": "Qualified",
    "proposal": "Proposal",
    "negotiation": "Negotiation",
    "won": "Won",
    "lost": "Lost",
}


def first_furthest(stage: str) -> str:
    """A new deal's furthest stage. A deal created at Lost has New as its furthest stage."""
    return "new" if stage == "lost" else stage


def advance_furthest(current: str, stage: str) -> str:
    """furthest_stage only moves forward, and Lost never counts as a step."""
    if stage == "lost":
        return current
    return stage if FURTHEST_ORDER.index(stage) > FURTHEST_ORDER.index(current) else current


def probability_for(stage: str, probability: int | None) -> int:
    """R3 and R4: the stage's usual probability, unless one is set by hand."""
    return USUAL_PROBABILITY[stage] if probability is None else probability


def make_customer(conn: Connection, contact_id: int | None, deal_name: str) -> None:
    """R6: the main contact of a won deal becomes a customer, with an entry on their timeline."""
    if contact_id is None:
        return
    status = conn.execute(select(contacts.c.status).where(contacts.c.id == contact_id)).scalar()
    if status is None or status == "customer":
        return
    conn.execute(update(contacts).where(contacts.c.id == contact_id).values(status="customer"))
    conn.execute(
        insert(activities).values(
            kind="became_customer",
            contact_id=contact_id,
            description=f"Became a customer when {deal_name} was won",
            occurred_at=utcnow(),
        )
    )


def change_stage(
    conn: Connection, deal: Any, to_stage: str, probability: int | None = None
) -> bool:
    """Apply R3, R5 and R6 to a deal moving to another stage. Returns False if the stage is the same.

    `deal` is the deal's row as it stands after any other changes in the same request, so the
    entries use its current name and main contact.
    """
    if to_stage == deal.stage:
        return False
    conn.execute(
        update(deals)
        .where(deals.c.id == deal.id)
        .values(
            stage=to_stage,
            probability=probability_for(to_stage, probability),
            furthest_stage=advance_furthest(deal.furthest_stage, to_stage),
        )
    )
    conn.execute(
        insert(activities).values(
            kind="stage_change",
            deal_id=deal.id,
            description=f"Moved from {STAGE_NAMES[deal.stage]} to {STAGE_NAMES[to_stage]}",
            occurred_at=utcnow(),
            from_stage=deal.stage,
            to_stage=to_stage,
        )
    )
    if to_stage == "won":
        make_customer(conn, deal.main_contact_id, deal.name)
    return True


def place(conn: Connection, deal_id: int, stage: str, before: int | None | Literal["top"]) -> None:
    """R9 and R10: put a deal in its column, just above `before`, at the bottom (None) or at the top.

    Positions are whole numbers from 0 at the top. The column's positions are rewritten, hidden
    Won and Lost cards included, so a card dropped at the bottom also goes below the hidden ones.
    """
    ids = list(
        conn.execute(
            select(deals.c.id)
            .where(deals.c.stage == stage, deals.c.id != deal_id)
            .order_by(deals.c.position, deals.c.id)
        ).scalars()
    )
    if before == "top":
        ids.insert(0, deal_id)
    elif before is None:
        ids.append(deal_id)
    else:
        if before not in ids:
            raise field_error("before_id", "Choose a card in the column the deal is moving to.")
        ids.insert(ids.index(before), deal_id)

    current = dict(
        conn.execute(select(deals.c.id, deals.c.position).where(deals.c.id.in_(ids))).all()
    )
    changes = [{"b_id": i, "b_position": n} for n, i in enumerate(ids) if current.get(i) != n]
    if changes:
        conn.execute(
            update(deals)
            .where(deals.c.id == bindparam("b_id"))
            .values(position=bindparam("b_position")),
            changes,
        )


def drop_main_contact_elsewhere(
    conn: Connection, contact_id: int, organization_id: int | None
) -> int:
    """R12: a contact who changes organization stops being main contact on deals elsewhere."""
    condition = deals.c.main_contact_id == contact_id
    if organization_id is not None:
        condition = condition & (deals.c.organization_id != organization_id)
    result = conn.execute(update(deals).where(condition).values(main_contact_id=None))
    return result.rowcount


def count(conn: Connection, table: Any, *conditions: Any) -> int:
    return conn.execute(select(func.count()).select_from(table).where(*conditions)).scalar_one()


def organization_impact(conn: Connection, organization_id: int) -> dict[str, int]:
    """R13 and R14: what deleting an organization takes with it."""
    deal_ids = select(deals.c.id).where(deals.c.organization_id == organization_id)
    return {
        "deals": count(conn, deals, deals.c.organization_id == organization_id),
        "activities": count(conn, activities, activities.c.deal_id.in_(deal_ids)),
        "contacts_kept": count(conn, contacts, contacts.c.organization_id == organization_id),
    }


def contact_impact(conn: Connection, contact_id: int) -> dict[str, int]:
    """R13 and R15."""
    return {
        "activities": count(conn, activities, activities.c.contact_id == contact_id),
        "deals_kept": count(conn, deals, deals.c.main_contact_id == contact_id),
    }


def deal_impact(conn: Connection, deal_id: int) -> dict[str, int]:
    """R13 and R16."""
    return {"activities": count(conn, activities, activities.c.deal_id == deal_id)}
