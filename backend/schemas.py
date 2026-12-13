"""Request and response models, and the 422 shape the frontend reads."""

import re
from datetime import date, datetime
from typing import Annotated, Any, Literal, LiteralString

from fastapi import HTTPException
from pydantic import BaseModel, BeforeValidator, ConfigDict, Field
from pydantic_core import PydanticCustomError

from backend.db import to_utc_text, utcnow

Stage = Literal["new", "qualified", "proposal", "negotiation", "won", "lost"]
Status = Literal["lead", "qualified", "customer"]
ManualKind = Literal["note", "call", "email"]

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
MAX_VALUE = 100_000_000

# Plain messages for the fields, used when Pydantic's own message is too technical.
FIELD_MESSAGES: dict[str, LiteralString] = {
    "name": "Enter a name.",
    "organization_id": "Choose an organization.",
    "main_contact_id": "Choose a contact who works at this organization.",
    "stage": "Choose a stage.",
    "status": "Choose a status.",
    "kind": "Choose note, call or email.",
    "value": "Enter a whole dollar amount from $0 to $100,000,000.",
    "probability": "Enter a whole percent from 0 to 100.",
    "close_date": "Enter a close date.",
    "follow_up_date": "Enter a date, or leave it empty.",
    "occurred_at": "Enter a date and time.",
    "description": "Enter a description.",
    "before_id": "Choose a card in the column the deal is moving to.",
}


def field_error(field: str, message: str) -> HTTPException:
    """A 422 with the same shape as FastAPI's own validation errors."""
    return HTTPException(
        status_code=422,
        detail=[{"loc": ["body", field], "msg": message, "type": "value_error"}],
    )


def friendly_errors(errors: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Rewrite Pydantic's messages into plain ones, keeping our own custom messages."""
    out = []
    for err in errors:
        loc = list(err.get("loc", ()))
        field = next((str(p) for p in reversed(loc) if isinstance(p, str) and p != "body"), "")
        msg = err.get("msg", "")
        if not err.get("type", "").startswith("accountable_"):
            msg = FIELD_MESSAGES.get(field, msg)
        out.append({"loc": loc, "msg": msg, "type": err.get("type", "value_error")})
    return out


def _fail(message: LiteralString) -> PydanticCustomError:
    return PydanticCustomError("accountable_invalid", message)


def _name(value: Any) -> Any:
    if value is None:
        raise _fail("Enter a name.")
    if isinstance(value, str):
        value = value.strip()
        if not value:
            raise _fail("Enter a name.")
        if len(value) > 200:
            raise _fail("Use 200 characters or fewer.")
    return value


def _optional_text(value: Any) -> Any:
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return value


def _email(value: Any) -> Any:
    value = _optional_text(value)
    if value is not None and (not isinstance(value, str) or not EMAIL_RE.match(value)):
        raise _fail("Enter an email address like dana@example.com.")
    return value


def _website(value: Any) -> Any:
    value = _optional_text(value)
    if isinstance(value, str) and "://" not in value:
        value = "https://" + value
    return value


def _required_text(message: LiteralString):
    def check(value: Any) -> Any:
        if value is None or (isinstance(value, str) and not value.strip()):
            raise _fail(message)
        return value.strip() if isinstance(value, str) else value

    return check


def _not_null(message: LiteralString):
    def check(value: Any) -> Any:
        if value is None:
            raise _fail(message)
        return value

    return check


Name = Annotated[str, BeforeValidator(_name)]
OptionalText = Annotated[str | None, BeforeValidator(_optional_text)]
Email = Annotated[str | None, BeforeValidator(_email)]
Website = Annotated[str | None, BeforeValidator(_website)]
Description = Annotated[str, BeforeValidator(_required_text("Enter a description."))]
Value = Annotated[int, Field(ge=0, le=MAX_VALUE)]
Probability = Annotated[int, Field(ge=0, le=100)]

# A PATCH sends only what changes. A field it leaves out is None and isn't saved (exclude_unset).
# These fields can't be cleared: their validator runs before the None is allowed, so null is refused.
NameChange = Annotated[str | None, BeforeValidator(_name)]


class Input(BaseModel):
    model_config = ConfigDict(extra="ignore")


# Organizations


class OrganizationIn(Input):
    name: Name
    website: Website = None
    industry: OptionalText = None
    notes: OptionalText = None


class OrganizationPatch(Input):
    name: NameChange = None
    website: Website = None
    industry: OptionalText = None
    notes: OptionalText = None


# Contacts


class ContactIn(Input):
    name: Name
    email: Email = None
    phone: OptionalText = None
    job_title: OptionalText = None
    organization_id: int | None = None
    status: Status = "lead"


class ContactPatch(Input):
    name: NameChange = None
    email: Email = None
    phone: OptionalText = None
    job_title: OptionalText = None
    organization_id: int | None = None
    status: Annotated[Status | None, BeforeValidator(_not_null("Choose a status."))] = None


# Deals


class DealIn(Input):
    name: Name
    organization_id: Annotated[int, BeforeValidator(_not_null("Choose an organization."))]
    main_contact_id: int | None = None
    stage: Stage
    value: Value
    probability: Probability | None = None
    close_date: Annotated[date, BeforeValidator(_not_null("Enter a close date."))]


class DealPatch(Input):
    name: NameChange = None
    organization_id: Annotated[
        int | None, BeforeValidator(_not_null("Choose an organization."))
    ] = None
    main_contact_id: int | None = None
    stage: Annotated[Stage | None, BeforeValidator(_not_null("Choose a stage."))] = None
    value: Annotated[Value | None, BeforeValidator(_not_null(FIELD_MESSAGES["value"]))] = None
    probability: Annotated[
        Probability | None, BeforeValidator(_not_null(FIELD_MESSAGES["probability"]))
    ] = None
    close_date: Annotated[date | None, BeforeValidator(_not_null("Enter a close date."))] = None


class MoveIn(Input):
    stage: Stage
    before_id: int | None = None


# Activities


class ActivityIn(Input):
    kind: ManualKind
    contact_id: int | None = None
    deal_id: int | None = None
    description: Description
    occurred_at: datetime | None = None
    follow_up_date: date | None = None
    follow_up_done: bool = False

    def occurred_text(self) -> str:
        """When it happened, or now if it wasn't sent."""
        return to_utc_text(self.occurred_at) if self.occurred_at else utcnow()


class ActivityPatch(Input):
    kind: Annotated[
        ManualKind | None, BeforeValidator(_not_null("Choose note, call or email."))
    ] = None
    description: Annotated[str | None, BeforeValidator(_required_text("Enter a description."))] = (
        None
    )
    occurred_at: Annotated[
        datetime | None, BeforeValidator(_not_null("Enter a date and time."))
    ] = None
    follow_up_date: date | None = None
    follow_up_done: Annotated[
        bool | None, BeforeValidator(_not_null("Choose done or not done."))
    ] = None


# The Copilot's conversation (3.14). The backend adds the instructions and the tools itself, so a
# message from the browser can only be the person's, the model's or a tool's result.


class ToolFunction(BaseModel):
    name: str
    arguments: str


class ToolCall(BaseModel):
    id: str
    type: Literal["function"] = "function"
    function: ToolFunction


class UserMessage(BaseModel):
    role: Literal["user"]
    content: Annotated[str, Field(min_length=1, max_length=2000)]


class AssistantMessage(BaseModel):
    role: Literal["assistant"]
    content: str | None = None
    # Some providers refuse an empty list, so no calls is no field.
    tool_calls: Annotated[list[ToolCall] | None, BeforeValidator(lambda calls: calls or None)] = (
        None
    )


class ToolMessage(BaseModel):
    role: Literal["tool"]
    tool_call_id: str
    content: str


ChatMessage = Annotated[UserMessage | AssistantMessage | ToolMessage, Field(discriminator="role")]


class ChatIn(Input):
    messages: Annotated[list[ChatMessage], Field(min_length=1)]


# Output


class Ref(BaseModel):
    id: int
    name: str


class PersonRef(BaseModel):
    """A person, by the name records show: the display name, or the email (R26)."""

    id: str
    name: str


class Stamped(BaseModel):
    """Who added the record and who last changed it, and when (R25). The people are null for a
    record from before sign-in. A request can't set them: the request models ignore them."""

    created_at: str
    created_by: PersonRef | None
    updated_at: str
    updated_by: PersonRef | None


class OrganizationOut(Stamped):
    id: int
    name: str
    website: str | None
    industry: str | None
    notes: str | None
    contact_count: int
    open_deal_count: int


class ContactOut(Stamped):
    id: int
    name: str
    email: str | None
    phone: str | None
    job_title: str | None
    organization: Ref | None
    status: Status


class DealOut(Stamped):
    id: int
    name: str
    organization: Ref
    main_contact: Ref | None
    stage: Stage
    value: int
    probability: int
    close_date: date
    position: int
    furthest_stage: str


class OrganizationDetail(OrganizationOut):
    contacts: list[ContactOut]
    deals: list[DealOut]


class ContactDetail(ContactOut):
    main_contact_deals: list[DealOut]


class TimelineEntry(Stamped):
    id: int
    kind: str
    description: str
    occurred_at: str
    follow_up_date: date | None
    follow_up_done: bool
    contact: Ref | None
    deal: Ref | None
    from_stage: str | None
    to_stage: str | None


class OrganizationImpact(BaseModel):
    deals: int
    activities: int
    contacts_kept: int


class ContactImpact(BaseModel):
    activities: int
    deals_kept: int


class DealImpact(BaseModel):
    activities: int


class Figure(BaseModel):
    value: int
    count: int


class WinRate(BaseModel):
    won: int
    lost: int


class MonthFigure(BaseModel):
    month: str
    revenue: int
    deals: int


class FunnelStage(BaseModel):
    stage: str
    value: int
    count: int


class FollowUps(BaseModel):
    overdue: list[TimelineEntry]
    coming_up: list[TimelineEntry]


class Dashboard(BaseModel):
    today: date
    open: Figure
    expected: int
    won_this_month: Figure
    won_last_month: Figure
    win_rate: WinRate
    months: list[MonthFigure]
    funnel: list[FunnelStage]
    follow_ups: FollowUps
    recent: list[TimelineEntry]
