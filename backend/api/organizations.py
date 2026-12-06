"""Organization routes (spec 3.4)."""

from typing import Any

from fastapi import APIRouter, Response
from sqlalchemy import Connection, Select, delete, func, insert, select

from backend import rules, timeline, who
from backend.api.contacts import contact_out, contact_query
from backend.api.deals import deal_out, deal_query
from backend.auth import CurrentPerson
from backend.db import Conn, added_by, contacts, deals, organizations, require
from backend.schemas import (
    OrganizationDetail,
    OrganizationImpact,
    OrganizationIn,
    OrganizationOut,
    OrganizationPatch,
    TimelineEntry,
)

router = APIRouter(tags=["organizations"])


def organization_query() -> Select:
    """Organizations with their numbers of contacts and open deals."""
    contact_count = (
        select(func.count())
        .where(contacts.c.organization_id == organizations.c.id)
        .scalar_subquery()
        .label("contact_count")
    )
    open_deal_count = (
        select(func.count())
        .where(deals.c.organization_id == organizations.c.id, deals.c.stage.in_(rules.OPEN_STAGES))
        .scalar_subquery()
        .label("open_deal_count")
    )
    query = select(
        organizations.c.id,
        organizations.c.name,
        organizations.c.website,
        organizations.c.industry,
        organizations.c.notes,
        contact_count,
        open_deal_count,
    )
    return who.with_people(query, organizations)


def organization_out(row: Any) -> dict[str, Any]:
    return {
        "id": row.id,
        "name": row.name,
        "website": row.website,
        "industry": row.industry,
        "notes": row.notes,
        "contact_count": row.contact_count,
        "open_deal_count": row.open_deal_count,
        **who.stamps(row),
    }


def load_organization(conn: Connection, organization_id: int) -> dict[str, Any]:
    require(conn, organizations, organization_id, "Organization")
    row = conn.execute(organization_query().where(organizations.c.id == organization_id)).one()
    out = organization_out(row)
    its_contacts = contact_query().where(contacts.c.organization_id == organization_id)
    out["contacts"] = [contact_out(r) for r in conn.execute(its_contacts.order_by(contacts.c.name))]
    its_deals = deal_query().where(deals.c.organization_id == organization_id)
    out["deals"] = [deal_out(r) for r in conn.execute(its_deals.order_by(deals.c.close_date))]
    return out


@router.get("/organizations", response_model=list[OrganizationOut])
def list_organizations(conn: Conn) -> list[dict[str, Any]]:
    query = organization_query().order_by(organizations.c.name, organizations.c.id)
    return [organization_out(r) for r in conn.execute(query)]


@router.post("/organizations", status_code=201, response_model=OrganizationDetail)
def create_organization(body: OrganizationIn, conn: Conn, person: CurrentPerson) -> dict[str, Any]:
    new_id = conn.execute(
        insert(organizations)
        .values(**body.model_dump(), **added_by(person.id))
        .returning(organizations.c.id)
    ).scalar_one()
    return load_organization(conn, new_id)


@router.get("/organizations/{organization_id}", response_model=OrganizationDetail)
def get_organization(organization_id: int, conn: Conn) -> dict[str, Any]:
    return load_organization(conn, organization_id)


@router.patch("/organizations/{organization_id}", response_model=OrganizationDetail)
def edit_organization(
    organization_id: int, body: OrganizationPatch, conn: Conn, person: CurrentPerson
) -> dict[str, Any]:
    organization = require(conn, organizations, organization_id, "Organization")
    data = body.model_dump(exclude_unset=True)
    rules.save_changes(conn, organizations, organization, data, person.id)
    return load_organization(conn, organization_id)


@router.delete("/organizations/{organization_id}", status_code=204)
def delete_organization(organization_id: int, conn: Conn) -> Response:
    """R14: the database deletes its deals and their activities, and keeps its contacts."""
    require(conn, organizations, organization_id, "Organization")
    conn.execute(delete(organizations).where(organizations.c.id == organization_id))
    return Response(status_code=204)


@router.get("/organizations/{organization_id}/delete-impact", response_model=OrganizationImpact)
def organization_delete_impact(organization_id: int, conn: Conn) -> dict[str, int]:
    require(conn, organizations, organization_id, "Organization")
    return rules.organization_impact(conn, organization_id)


@router.get("/organizations/{organization_id}/timeline", response_model=list[TimelineEntry])
def organization_timeline(organization_id: int, conn: Conn) -> list[dict[str, Any]]:
    require(conn, organizations, organization_id, "Organization")
    return timeline.for_organization(conn, organization_id)
