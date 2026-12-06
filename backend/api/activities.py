"""Activity routes: notes, calls and emails (spec 3.4, R17, R23)."""

from typing import Any

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import Connection, Table, delete, insert, select

from backend import rules, timeline
from backend.auth import CurrentPerson
from backend.db import Conn, activities, added_by, contacts, deals, require, to_utc_text
from backend.schemas import ActivityIn, ActivityPatch, TimelineEntry, field_error

router = APIRouter(tags=["activities"])

AUTOMATIC = ("stage_change", "became_customer")


def load_entry(conn: Connection, activity_id: int) -> dict[str, Any]:
    row = conn.execute(timeline.entries_query().where(activities.c.id == activity_id)).one()
    return timeline.entry(row)


def exists(conn: Connection, table: Table, record_id: int) -> bool:
    return conn.execute(select(table.c.id).where(table.c.id == record_id)).first() is not None


def refuse_automatic(row: Any) -> None:
    if row.kind in AUTOMATIC:
        raise HTTPException(
            status_code=409,
            detail="Automatic entries can't be edited or deleted.",
        )


@router.post("/activities", status_code=201, response_model=TimelineEntry)
def log_activity(body: ActivityIn, conn: Conn, person: CurrentPerson) -> dict[str, Any]:
    if (body.contact_id is None) == (body.deal_id is None):
        raise field_error("contact_id", "Log the activity on one contact or one deal.")
    if body.contact_id is not None and not exists(conn, contacts, body.contact_id):
        raise field_error("contact_id", "Choose a contact.")
    if body.deal_id is not None and not exists(conn, deals, body.deal_id):
        raise field_error("deal_id", "Choose a deal.")
    if body.follow_up_done and body.follow_up_date is None:
        raise field_error("follow_up_done", "Set a follow-up date before marking it done.")
    new_id = conn.execute(
        insert(activities)
        .values(
            kind=body.kind,
            contact_id=body.contact_id,
            deal_id=body.deal_id,
            description=body.description,
            occurred_at=body.occurred_text(),
            follow_up_date=body.follow_up_date,
            follow_up_done=body.follow_up_done,
            **added_by(person.id),
        )
        .returning(activities.c.id)
    ).scalar_one()
    return load_entry(conn, new_id)


@router.patch("/activities/{activity_id}", response_model=TimelineEntry)
def edit_activity(
    activity_id: int, body: ActivityPatch, conn: Conn, person: CurrentPerson
) -> dict[str, Any]:
    """Edits a note, call or email, including marking its follow-up done or not done."""
    row = require(conn, activities, activity_id, "Activity")
    refuse_automatic(row)
    data = body.model_dump(exclude_unset=True)
    if "occurred_at" in data:
        data["occurred_at"] = to_utc_text(data["occurred_at"])
    follow_up_date = data.get("follow_up_date", row.follow_up_date)
    if follow_up_date is None:
        if data.get("follow_up_done"):
            raise field_error("follow_up_done", "Set a follow-up date before marking it done.")
        data["follow_up_done"] = False  # clearing the date clears "done"
    rules.save_changes(conn, activities, row, data, person.id)
    return load_entry(conn, activity_id)


@router.delete("/activities/{activity_id}", status_code=204)
def delete_activity(activity_id: int, conn: Conn) -> Response:
    row = require(conn, activities, activity_id, "Activity")
    refuse_automatic(row)
    conn.execute(delete(activities).where(activities.c.id == activity_id))
    return Response(status_code=204)
