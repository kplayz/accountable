"""The FastAPI app: startup, routers, the health check and the built frontend."""

from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import FileResponse, JSONResponse

from backend import auth, migrate, settings
from backend.db import make_engine
from backend.schemas import friendly_errors
from backend.settings import Setup


def create_app(setup: Setup) -> FastAPI:
    """Make the app for a setup, once its database is up to date (3.1, 3.3).

    A new database also gets the sample data, in the same transaction as its tables (migrate.py).
    """
    engine = make_engine(setup)
    migrate.bring_up_to_date(engine, sample_data_on=settings.today(setup))

    # FastAPI's docs pages and schema sit outside /api, where no sign-in is asked for, so against
    # Supabase they're off and those addresses get the frontend (Q7). Locally they stay on.
    if setup.sign_in == "local":
        app = FastAPI(title="Accountable")
    else:
        app = FastAPI(title="Accountable", docs_url=None, redoc_url=None, openapi_url=None)
    app.state.engine = engine
    app.state.setup = setup
    # Middleware added later wraps what came before, so the host check below runs first, then the
    # sign-in check, before any route or its body (Q7, Q9, Risk 4).
    auth.install(app, setup)
    if setup.local_only:
        # Q7: answer only requests addressed to this computer, so a web page that points its own
        # name at 127.0.0.1 (DNS rebinding) can't read the data. The port doesn't matter here.
        app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])

    @app.exception_handler(RequestValidationError)
    async def validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(
            status_code=422, content={"detail": friendly_errors(list(exc.errors()))}
        )

    from backend.api import (
        activities,
        contacts,
        copilot,
        dashboard,
        deals,
        organizations,
        sign_in,
    )

    for module in (organizations, contacts, deals, activities, dashboard, copilot, sign_in):
        app.include_router(module.router, prefix="/api")
    if setup.sign_in == "local":
        # The stand-in's sign-in exists only in the local setup (3.12).
        app.include_router(sign_in.local_router, prefix="/api")

    @app.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    if setup.frontend:
        serve_frontend(app, setup.frontend)  # last, so every route above comes first
    return app


# The built files' types, rather than this computer's own list, which has none for .woff2.
MEDIA_TYPES = {
    ".js": "text/javascript",
    ".css": "text/css",
    ".html": "text/html",
    ".svg": "image/svg+xml",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
}


def serve_frontend(app: FastAPI, dist: Path) -> None:
    """The built frontend (3.13): each file at its own address, and index.html for any other
    address, so the frontend's router shows the page or "Page not found". An /api/... address
    that isn't a route gets a JSON 404 instead."""
    index = dist / "index.html"
    if not index.is_file():
        raise RuntimeError(f"There's no built frontend in {dist}. Run `npm run build` first.")
    # The built files, listed once here, so an address is looked up in this list and never on disk.
    # Joined to dist, an address could lead out of it through "..", and on Windows a network path
    # such as \\host\share replaces dist altogether: just checking for the file connects to that
    # host and offers it the user's Windows login.
    built = {file.relative_to(dist).as_posix(): file for file in dist.rglob("*") if file.is_file()}

    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str) -> FileResponse:
        if path == "api" or path.startswith("api/"):
            raise HTTPException(status_code=404)
        file = built.get(path)
        if file:
            return FileResponse(file, media_type=MEDIA_TYPES.get(file.suffix))
        # A new build changes index.html, so the browser checks for a new one each time.
        return FileResponse(index, headers={"Cache-Control": "no-cache"})


def __getattr__(name: str) -> Any:
    """`backend.main:app` for uvicorn, in the local setup, made on first use so importing this
    module opens nothing."""
    if name == "app":
        app = create_app(settings.local())
        globals()["app"] = app
        return app
    raise AttributeError(name)
