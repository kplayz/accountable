"""Where the database lives, and what day it is."""

import os
from datetime import date
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB = REPO_ROOT / "data" / "accountable.db"


def db_path() -> Path:
    """ACCOUNTABLE_DB, or data/accountable.db under the repo root.

    This only works out the path. The folder is made when the database is opened (make_engine),
    so asking where the database is never creates anything.
    """
    raw = os.environ.get("ACCOUNTABLE_DB")
    return Path(raw).resolve() if raw else DEFAULT_DB


def today() -> date:
    """The computer's date (R24). Only the tests set ACCOUNTABLE_TODAY."""
    raw = os.environ.get("ACCOUNTABLE_TODAY")
    return date.fromisoformat(raw) if raw else date.today()
