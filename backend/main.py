"""The FastAPI app: startup, routers and the health check."""

from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import inspect

from backend import settings
from backend.db import make_engine, metadata
from backend.schemas import friendly_errors


def create_app(db_path: Path | str | None = None) -> FastAPI:
    """Make the app. A new database gets its tables and the sample data.

    It decides by whether the tables existed, never by whether they're empty, so a user who
    deletes everything doesn't get the sample data back on the next start.
    """
    engine = make_engine(db_path or settings.db_path())

    is_new = not inspect(engine).has_table("organizations")
    metadata.create_all(engine)
    if is_new:
        from backend.seed import build

        with engine.begin() as conn:
            build(conn, settings.today())

    app = FastAPI(title="Accountable")
    app.state.engine = engine

    @app.exception_handler(RequestValidationError)
    async def validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(status_code=422, content={"detail": friendly_errors(list(exc.errors()))})

    from backend.api import activities, contacts, dashboard, deals, organizations

    for module in (organizations, contacts, deals, activities, dashboard):
        app.include_router(module.router, prefix="/api")

    @app.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    return app


def __getattr__(name: str) -> Any:
    """`backend.main:app` for uvicorn, made on first use so importing this module opens nothing."""
    if name == "app":
        app = create_app()
        globals()["app"] = app
        return app
    raise AttributeError(name)
