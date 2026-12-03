"""Q5 and Q7: the root npm scripts work the same everywhere and keep the backend local."""

import json
import re

from backend.settings import REPO_ROOT

SCRIPTS = json.loads((REPO_ROOT / "package.json").read_text(encoding="utf-8"))["scripts"]


def test_the_backend_listens_only_on_127_0_0_1():
    assert "--host 127.0.0.1" in SCRIPTS["dev:api"]
    assert "0.0.0.0" not in json.dumps(SCRIPTS)
    config = (REPO_ROOT / "e2e" / "playwright.config.ts").read_text(encoding="utf-8")
    assert "--host 127.0.0.1" in config and "0.0.0.0" not in config


def test_no_script_sets_an_environment_variable_inline():
    inline = re.compile(r"(^|&&|\s)[A-Z_][A-Z0-9_]*=\S")
    for name, command in SCRIPTS.items():
        assert not inline.search(command), f"{name} sets a variable inline, which fails on Windows"
        assert "cross-env" not in command


def test_npm_test_runs_vitest_then_pytest_then_playwright():
    # One suite at a time, in this order. A failing suite doesn't stop the others, and
    # concurrently's default of --success all makes npm test fail if any suite fails.
    test = SCRIPTS["test"]
    assert test.startswith("concurrently --max-processes 1 ")
    assert test.endswith('"npm:test:web" "npm:test:api" "npm:test:e2e"')
    assert "--kill-others" not in test and "--success" not in test
    assert SCRIPTS["test:web"] == "npm test -w frontend"
    assert SCRIPTS["test:api"] == "uv run pytest"
    assert SCRIPTS["test:e2e"].startswith("playwright test")
    frontend = json.loads((REPO_ROOT / "frontend" / "package.json").read_text(encoding="utf-8"))["scripts"]
    assert "vitest run" in frontend["test"]


def test_install_dev_and_seed():
    assert SCRIPTS["postinstall"] == "uv sync"
    assert SCRIPTS["dev"].startswith("concurrently --kill-others")
    assert "--reload" not in SCRIPTS["dev:api"]
    # wait-on sends HEAD unless told otherwise, and /api/health answers only GET.
    assert "wait-on http-get://127.0.0.1:8000/api/health" in SCRIPTS["dev:web"]
    assert SCRIPTS["seed"] == "uv run python -m backend.seed"
    assert "python3" not in json.dumps(SCRIPTS) and "pip " not in json.dumps(SCRIPTS)
