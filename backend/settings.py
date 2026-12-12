"""Which setup the backend runs in (3.13), and what day it is (R24)."""

import os
from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import date, datetime
from pathlib import Path
from typing import Literal, TypedDict
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB = REPO_ROOT / "data" / "accountable.db"
BUILT_FRONTEND = REPO_ROOT / "frontend" / "dist"
SUPABASE_SETTINGS = ("DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY")
OPENROUTER_SETTINGS = ("OPENROUTER_API_KEY", "OPENROUTER_MODEL")
DEFAULT_MODEL = "openrouter/free"


class OpenRouter(TypedDict):
    openrouter_key: str | None
    openrouter_model: str


@dataclass(frozen=True)
class Setup:
    """Which setup the backend runs in. The command that starts it decides, never which settings
    happen to be set (3.13)."""

    sign_in: Literal["local", "supabase"]
    # The SQLite file as a Path, or Postgres's URL as text.
    database: Path | str
    # Q7: answer only requests addressed to 127.0.0.1 or localhost.
    local_only: bool
    # The built frontend, when the backend serves it.
    frontend: Path | None = None
    supabase_url: str | None = None
    publishable_key: str | None = None
    # A secret, so it's left out of the repr. Without one, the Copilot isn't set up.
    openrouter_key: str | None = field(default=None, repr=False)
    openrouter_model: str = DEFAULT_MODEL


def db_path() -> Path:
    """ACCOUNTABLE_DB, or data/accountable.db under the repo root.

    This only works out the path. The folder is made when the database is opened (make_engine),
    so asking where the database is never creates anything.
    """
    raw = os.environ.get("ACCOUNTABLE_DB")
    return Path(raw).resolve() if raw else DEFAULT_DB


def local() -> Setup:
    """`npm run dev`, `npm run seed` and the tests: SQLite and the stand-in sign-in.

    It never reads a Supabase setting, so it can't reach Supabase whatever is set. Nor an
    OpenRouter one, so the tests can't reach a model. `npm run dev` adds those (dev.py).
    """
    return Setup(sign_in="local", database=db_path(), local_only=True)


def supabase(local_only: bool = False) -> Setup:
    """`npm run live` and Render: Postgres and Supabase Auth, serving the built frontend.

    Refuses to start while any of the three settings is missing, and names them. It never prints
    a setting's value: DATABASE_URL holds the database password.
    """
    missing = [name for name in SUPABASE_SETTINGS if not os.environ.get(name, "").strip()]
    if missing:
        raise SystemExit(
            f"Can't start against Supabase. These settings aren't set: {', '.join(missing)}."
        )
    team_time_zone()  # an unknown zone stops the start here, not every request later
    return Setup(
        sign_in="supabase",
        database=psycopg_url(os.environ["DATABASE_URL"].strip()),
        local_only=local_only,
        frontend=BUILT_FRONTEND,
        supabase_url=os.environ["SUPABASE_URL"].strip().rstrip("/"),
        publishable_key=os.environ["SUPABASE_PUBLISHABLE_KEY"].strip(),
        **openrouter(os.environ),
    )


def openrouter(values: Mapping[str, str]) -> OpenRouter:
    """The two OpenRouter settings, as a Setup takes them. A blank one counts as unset."""
    key, model = (values.get(name, "").strip() for name in OPENROUTER_SETTINGS)
    return {"openrouter_key": key or None, "openrouter_model": model or DEFAULT_MODEL}


def psycopg_url(url: str) -> str:
    """Supabase's connection string starts postgresql://, which SQLAlchemy gives to psycopg2. The
    driver installed is psycopg 3 (Risk 9)."""
    scheme, separator, rest = url.partition("://")
    if separator and scheme in ("postgresql", "postgres"):
        return f"postgresql+psycopg://{rest}"
    return url


def team_time_zone() -> ZoneInfo | None:
    """TEAM_TIME_ZONE, as set in Render, or None where it isn't set."""
    name = os.environ.get("TEAM_TIME_ZONE", "").strip()
    if not name:
        return None
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        raise SystemExit(
            "TEAM_TIME_ZONE isn't a time zone name, such as America/New_York."
        ) from None


def today(setup: Setup) -> date:
    """What "today" and "this month" mean (R24).

    ACCOUNTABLE_TODAY, which only the tests set, counts only in the local setup, so it can never
    count on Render. Then the date in TEAM_TIME_ZONE, where it's set, or else this computer's date.
    """
    fixed = os.environ.get("ACCOUNTABLE_TODAY")
    if fixed and setup.sign_in == "local":
        return date.fromisoformat(fixed)
    zone = team_time_zone()
    return datetime.now(zone).date() if zone else date.today()
