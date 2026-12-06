"""Which sign-in to show, who is signed in, and the local stand-in's sign-in (3.4, 3.12)."""

from datetime import date
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel, BeforeValidator
from pydantic_core import PydanticCustomError

from backend import settings
from backend.auth import CurrentPerson, SignedIn, StandIn
from backend.schemas import Input
from backend.seed import MADE_UP_PEOPLE

router = APIRouter(tags=["sign-in"])
# Added only in the local setup, so against Supabase the route isn't there at all (3.12).
local_router = APIRouter(tags=["sign-in"])

MADE_UP_BY_ID = {person.id: person for person in MADE_UP_PEOPLE}


class Person(BaseModel):
    """A person as the sign-in screen and the menu show them. `name` is the display name, or null
    when there's none, so the initials can come from the email (2.8)."""

    id: str
    name: str | None
    email: str


class LocalSignInSettings(BaseModel):
    kind: Literal["local"] = "local"
    people: list[Person]


class SupabaseSignInSettings(BaseModel):
    kind: Literal["supabase"] = "supabase"
    url: str
    publishable_key: str


class Me(Person):
    today: date


def _made_up_person(value: Any) -> Any:
    if not isinstance(value, str) or value not in MADE_UP_BY_ID:
        raise PydanticCustomError("accountable_invalid", "Choose one of the made-up people.")
    return value


class LocalSignIn(Input):
    person_id: Annotated[str, BeforeValidator(_made_up_person)]


class Token(BaseModel):
    token: str


@router.get("/sign-in-settings", response_model=LocalSignInSettings | SupabaseSignInSettings)
def sign_in_settings(request: Request) -> LocalSignInSettings | SupabaseSignInSettings:
    """Which sign-in screen to show (2.8). Needs no sign-in."""
    setup = request.app.state.setup
    if setup.sign_in == "local":
        return LocalSignInSettings(
            people=[Person(id=p.id, name=p.display_name, email=p.email) for p in MADE_UP_PEOPLE]
        )
    return SupabaseSignInSettings(url=setup.supabase_url, publishable_key=setup.publishable_key)


@router.get("/me", response_model=Me)
def me(person: CurrentPerson, request: Request) -> Me:
    """The signed-in person, and the date the backend counts as today (R24)."""
    return Me(
        id=person.id,
        name=person.display_name,
        email=person.email,
        today=settings.today(request.app.state.setup),
    )


@local_router.post("/local/sign-in", response_model=Token)
def local_sign_in(body: LocalSignIn, request: Request) -> Token:
    """Signs in as one of the made-up people, with no password. Needs no sign-in."""
    stand_in: StandIn = request.app.state.issuer
    person = MADE_UP_BY_ID[body.person_id]
    return Token(token=stand_in.sign(SignedIn.of(person.id, person.email, person.display_name)))
