"""Who added and last changed a record, as the API sends them (R25, R26)."""

from typing import Any

from sqlalchemy import ColumnElement, FromClause, Select, Table, func

from backend.db import people

_added = people.alias("added_by_person")
_changed = people.alias("changed_by_person")


def _name(person: FromClause) -> ColumnElement[str]:
    """R26: the display name, or the email when none is set."""
    return func.coalesce(func.nullif(person.c.display_name, ""), person.c.email)


def with_people(query: Select, table: Table) -> Select:
    """The query, plus when the table's record was added and last changed, and by whom."""
    return (
        query.add_columns(
            table.c.created_at,
            _added.c.id.label("created_by_id"),
            _name(_added).label("created_by_name"),
            table.c.updated_at,
            _changed.c.id.label("updated_by_id"),
            _name(_changed).label("updated_by_name"),
        )
        .outerjoin(_added, table.c.created_by == _added.c.id)
        .outerjoin(_changed, table.c.updated_by == _changed.c.id)
    )


def stamps(row: Any) -> dict[str, Any]:
    """The four fields every record and timeline entry carries. A person is null on a record from
    before sign-in."""
    return {
        "created_at": row.created_at,
        "created_by": _person(row.created_by_id, row.created_by_name),
        "updated_at": row.updated_at,
        "updated_by": _person(row.updated_by_id, row.updated_by_name),
    }


def _person(person_id: str | None, name: str | None) -> dict[str, str | None] | None:
    return {"id": person_id, "name": name} if person_id else None
