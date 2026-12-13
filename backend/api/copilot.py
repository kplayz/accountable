"""The Copilot's two routes (3.4, 3.14). Neither opens a database transaction: a model can take a
long time to answer, and a POST that held the save lock would stop everyone else's saves."""

from typing import Any

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from backend import copilot, settings
from backend.auth import CurrentPerson
from backend.schemas import AssistantMessage, ChatIn

router = APIRouter(tags=["copilot"])


class CopilotSettings(BaseModel):
    available: bool


@router.get("/copilot", response_model=CopilotSettings)
def copilot_settings(request: Request) -> CopilotSettings:
    """Whether there's a key, so the panel can say so as soon as it opens (2.10)."""
    return CopilotSettings(available=request.app.state.setup.openrouter_key is not None)


@router.post("/copilot/chat", response_model=AssistantMessage)
def chat(body: ChatIn, person: CurrentPerson, request: Request) -> dict[str, Any]:
    setup = request.app.state.setup
    if setup.openrouter_key is None:
        raise HTTPException(status_code=503, detail=copilot.NOT_SET_UP)
    try:
        return copilot.ask(
            setup.openrouter_key,
            setup.openrouter_model,
            copilot.instructions(person.name, settings.today(setup)),
            [message.model_dump(exclude_none=True) for message in body.messages],
        )
    except copilot.CopilotError as error:
        raise HTTPException(status_code=error.status, detail=error.message) from None
