"""Contact routes (spec 3.4)."""

from typing import Any

from fastapi import APIRouter, Response
from sqlalchemy import Connection, Select, delete, insert, select

from backend import rules, timeline, who
from backend.api.deals import deal_out, deal_query
from backend.auth import CurrentPerson
from backend.db import Conn, added_by, contacts, deals, organizations, require
from backend.schemas import (
    ContactDetail,
    ContactImpact,
    ContactIn,
    ContactOut,
    ContactPatch,
    Status,
    TimelineEntry,
    field_error,
)

router = APIRouter(tags=["contacts"])

_org = organizations.alias("contact_org")


def contact_query() -> Select:
    """Contacts with their organization's name."""
    query = select(
        contacts.c.id,
        contacts.c.name,
        contacts.c.email,
        contacts.c.phone,
        contacts.c.job_title,
        contacts.c.status,
        _org.c.id.label("org_id"),
        _org.c.name.label("org_name"),
    ).select_from(contacts.outerjoin(_org, contacts.c.organization_id == _org.c.id))
    return who.with_people(query, contacts)


def contact_out(row: Any) -> dict[str, Any]:
    return {
        "id": row.id,
        "name": row.name,
        "email": row.email,
        "phone": row.phone,
        "job_title": row.job_title,
        "organization": {"id": row.org_id, "name": row.org_name} if row.org_id else None,
        "status": row.status,
        **who.stamps(row),
    }


def load_contact(conn: Connection, contact_id: int) -> dict[str, Any]:
    require(conn, contacts, contact_id, "Contact")
    out = contact_out(conn.execute(contact_query().where(contacts.c.id == contact_id)).one())
    their_deals = (
        deal_query().where(deals.c.main_contact_id == contact_id).order_by(deals.c.close_date)
    )
    out["main_contact_deals"] = [deal_out(r) for r in conn.execute(their_deals)]
    return out


def check_organization(conn: Connection, organization_id: int | None) -> None:
    if organization_id is None:
        return
    found = conn.execute(
        select(organizations.c.id).where(organizations.c.id == organization_id)
    ).first()
    if found is None:
        raise field_error("organization_id", "Choose an organization, or leave it empty.")


@router.get("/contacts", response_model=list[ContactOut])
def list_contacts(conn: Conn, status: Status | None = None) -> list[dict[str, Any]]:
    query = contact_query().order_by(contacts.c.name, contacts.c.id)
    if status is not None:
        query = query.where(contacts.c.status == status)
    return [contact_out(r) for r in conn.execute(query)]


@router.post("/contacts", status_code=201, response_model=ContactDetail)
def create_contact(body: ContactIn, conn: Conn, person: CurrentPerson) -> dict[str, Any]:
    check_organization(conn, body.organization_id)
    contact_id = conn.execute(
        insert(contacts).values(**body.model_dump(), **added_by(person.id)).returning(contacts.c.id)
    ).scalar_one()
    return load_contact(conn, contact_id)


@router.get("/contacts/{contact_id}", response_model=ContactDetail)
def get_contact(contact_id: int, conn: Conn) -> dict[str, Any]:
    return load_contact(conn, contact_id)


@router.patch("/contacts/{contact_id}", response_model=ContactDetail)
def edit_contact(
    contact_id: int, body: ContactPatch, conn: Conn, person: CurrentPerson
) -> dict[str, Any]:
    contact = require(conn, contacts, contact_id, "Contact")
    data = body.model_dump(exclude_unset=True)
    if "organization_id" in data and data["organization_id"] != contact.organization_id:
        check_organization(conn, data["organization_id"])
        rules.drop_main_contact_elsewhere(conn, contact_id, data["organization_id"], person.id)
    rules.save_changes(conn, contacts, contact, data, person.id)
    return load_contact(conn, contact_id)


@router.delete("/contacts/{contact_id}", status_code=204)
def delete_contact(contact_id: int, conn: Conn) -> Response:
    """R15: the database deletes their activities and clears them as main contact."""
    require(conn, contacts, contact_id, "Contact")
    conn.execute(delete(contacts).where(contacts.c.id == contact_id))
    return Response(status_code=204)


@router.get("/contacts/{contact_id}/delete-impact", response_model=ContactImpact)
def contact_delete_impact(contact_id: int, conn: Conn) -> dict[str, int]:
    require(conn, contacts, contact_id, "Contact")
    return rules.contact_impact(conn, contact_id)


@router.get("/contacts/{contact_id}/timeline", response_model=list[TimelineEntry])
def contact_timeline(contact_id: int, conn: Conn) -> list[dict[str, Any]]:
    require(conn, contacts, contact_id, "Contact")
    return timeline.for_contact(conn, contact_id)
