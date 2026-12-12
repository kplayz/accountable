"""What `npm run dev` starts: the local setup, with the Copilot's two OpenRouter settings.

They come from the environment, or else from .env. Every other line of that file is ignored, so
no Supabase setting gets through.
"""

import os
from dataclasses import replace
from pathlib import Path
from typing import Any

from backend import settings
from backend.main import create_app
from backend.settings import OPENROUTER_SETTINGS, REPO_ROOT, Setup

SETTINGS_FILE = REPO_ROOT / ".env"


def local_with_copilot() -> Setup:
    in_file = openrouter_lines(SETTINGS_FILE)
    values = {name: os.environ.get(name) or in_file.get(name, "") for name in OPENROUTER_SETTINGS}
    return replace(settings.local(), **settings.openrouter(values))


def openrouter_lines(path: Path) -> dict[str, str]:
    """The OpenRouter lines of a settings file, or nothing where there's no file."""
    if not path.is_file():
        return {}
    found = {}
    # utf-8-sig, because Windows editors may start the file with a byte order mark.
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        name, separator, value = line.partition("=")
        name = name.strip().removeprefix("export ").strip()
        if separator and name in OPENROUTER_SETTINGS:
            found[name] = unquoted(value.strip())
    return found


def unquoted(value: str) -> str:
    """The value without its quotes, or without the comment that follows an unquoted one."""
    if value[:1] in ("'", '"'):
        return value[1:].partition(value[0])[0]
    return value.partition(" #")[0].strip()


def __getattr__(name: str) -> Any:
    """`backend.dev:app` for uvicorn, made on first use so importing this module opens nothing."""
    if name == "app":
        app = create_app(local_with_copilot())
        globals()["app"] = app
        return app
    raise AttributeError(name)
