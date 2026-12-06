"""Deal routes, including moves on the board (spec 3.4)."""

from typing import Any

from fastapi import APIRouter, Response
from sqlalchemy import Connection, Select, delete, insert, select, update

from backend import rules, timeline, who
from backend.auth import CurrentPerson
from backend.db import Conn, added_by, changed_by, contacts, deals, organizations, require
from backend.schemas import (
    DealImpact,
    DealIn,
    DealOut,
    DealPatch,
    MoveIn,
    TimelineEntry,
    field_error,
)

router = APIRouter(tags=["deals"])

_org = organizations.alias("deal_org")
_contact = contacts.alias("deal_contact")


def deal_query() -> Select:
    """Deals with their organization's and main contact's names."""
    query = select(
        deals.c.id,
        deals.c.name,
        deals.c.stage,
        deals.c.value,
        deals.c.probability,
        deals.c.close_date,
        deals.c.position,
        deals.c.furthest_stage,
        _org.c.id.label("org_id"),
        _org.c.name.label("org_name"),
        _contact.c.id.label("contact_id"),
        _contact.c.name.label("contact_name"),
    ).select_from(
        deals.join(_org, deals.c.organization_id == _org.c.id).outerjoin(
            _contact, deals.c.main_contact_id == _contact.c.id
        )
    )
    return who.with_people(query, deals)


def deal_out(row: Any) -> dict[str, Any]:
    return {
        "id": row.id,
        "name": row.name,
        "organization": {"id": row.org_id, "name": row.org_name},
        "main_contact": {"id": row.contact_id, "name": row.contact_name}
        if row.contact_id
        else None,
        "stage": row.stage,
        "value": row.value,
        "probability": row.probability,
        "close_date": row.close_date,
        "position": row.position,
        "furthest_stage": row.furthest_stage,
        **who.stamps(row),
    }


def load_deal(conn: Connection, deal_id: int) -> dict[str, Any]:
    require(conn, deals, deal_id, "Deal")
    return deal_out(conn.execute(deal_query().where(deals.c.id == deal_id)).one())


def check_organization(conn: Connection, organization_id: int) -> None:
    found = conn.execute(
        select(organizations.c.id).where(organizations.c.id == organization_id)
    ).first()
    if found is None:
        raise field_error("organization_id", "Choose an organization.")


def check_main_contact(conn: Connection, contact_id: int | None, organization_id: int) -> None:
    """R11: the main contact must work at the deal's organization."""
    if contact_id is None:
        return
    org = conn.execute(
        select(contacts.c.organization_id).where(contacts.c.id == contact_id)
    ).first()
    if org is None or org.organization_id != organization_id:
        raise field_error("main_contact_id", "Choose a contact who works at this organization.")


@router.get("/deals", response_model=list[DealOut])
def list_deals(conn: Conn) -> list[dict[str, Any]]:
    return [deal_out(r) for r in conn.execute(deal_query().order_by(deals.c.id))]


@router.post("/deals", status_code=201, response_model=DealOut)
def create_deal(body: DealIn, conn: Conn, person: CurrentPerson) -> dict[str, Any]:
    check_organization(conn, body.organization_id)
    check_main_contact(conn, body.main_contact_id, body.organization_id)
    deal_id = conn.execute(
        insert(deals)
        .values(
            name=body.name,
            organization_id=body.organization_id,
            main_contact_id=body.main_contact_id,
            stage=body.stage,
            value=body.value,
            probability=rules.probability_for(body.stage, body.probability),
            close_date=body.close_date,
            position=0,
            furthest_stage=rules.first_furthest(body.stage),
            **added_by(person.id),
        )
        .returning(deals.c.id)
    ).scalar_one()
    rules.place(conn, deal_id, body.stage, "top")
    if body.stage == "won":
        rules.make_customer(conn, body.main_contact_id, body.name, person.id)
    return load_deal(conn, deal_id)


@router.get("/deals/{deal_id}", response_model=DealOut)
def get_deal(deal_id: int, conn: Conn) -> dict[str, Any]:
    return load_deal(conn, deal_id)


@router.patch("/deals/{deal_id}", response_model=DealOut)
def edit_deal(deal_id: int, body: DealPatch, conn: Conn, person: CurrentPerson) -> dict[str, Any]:
    """Applies R3, R5, R6, R10 and R11."""
    deal = require(conn, deals, deal_id, "Deal")
    data = body.model_dump(exclude_unset=True)

    organization_id = data.get("organization_id", deal.organization_id)
    if "organization_id" in data:
        check_organization(conn, organization_id)
    if "main_contact_id" in data:
        main_contact_id = data["main_contact_id"]
        check_main_contact(conn, main_contact_id, organization_id)
    elif organization_id != deal.organization_id:
        main_contact_id = None  # R11: a new organization clears the main contact
    else:
        main_contact_id = deal.main_contact_id

    values = {k: data[k] for k in ("name", "value", "close_date") if k in data}
    values.update(organization_id=organization_id, main_contact_id=main_contact_id)
    stage = data.get("stage", deal.stage)
    if stage == deal.stage and "probability" in data:
        values["probability"] = data["probability"]
    rules.save_changes(conn, deals, deal, values, person.id)

    if stage != deal.stage:
        current = require(conn, deals, deal_id, "Deal")
        rules.change_stage(conn, current, stage, person.id, data.get("probability"))
        rules.place(conn, deal_id, stage, "top")
    return load_deal(conn, deal_id)


@router.post("/deals/{deal_id}/move", response_model=DealOut)
def move_deal(deal_id: int, body: MoveIn, conn: Conn, person: CurrentPerson) -> dict[str, Any]:
    """Puts the deal just above `before_id` in the column, or at the bottom when it's null.

    Only this deal counts as changed, not the cards that shift to make room (R25).
    """
    deal = require(conn, deals, deal_id, "Deal")
    rules.change_stage(conn, deal, body.stage, person.id)
    if rules.place(conn, deal_id, body.stage, body.before_id):
        conn.execute(update(deals).where(deals.c.id == deal_id).values(**changed_by(person.id)))
    return load_deal(conn, deal_id)


@router.delete("/deals/{deal_id}", status_code=204)
def delete_deal(deal_id: int, conn: Conn) -> Response:
    """R16: the database deletes its activities."""
    require(conn, deals, deal_id, "Deal")
    conn.execute(delete(deals).where(deals.c.id == deal_id))
    return Response(status_code=204)


@router.get("/deals/{deal_id}/delete-impact", response_model=DealImpact)
def deal_delete_impact(deal_id: int, conn: Conn) -> dict[str, int]:
    require(conn, deals, deal_id, "Deal")
    return rules.deal_impact(conn, deal_id)


@router.get("/deals/{deal_id}/timeline", response_model=list[TimelineEntry])
def deal_timeline(deal_id: int, conn: Conn) -> list[dict[str, Any]]:
    require(conn, deals, deal_id, "Deal")
    return timeline.for_deal(conn, deal_id)
