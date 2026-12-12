"""Q5 and Q7: the root npm scripts work the same everywhere and keep the backend local, and 3.13:
the commands that run it against Supabase, and Render's service."""

import json
import re

from backend.settings import REPO_ROOT

PACKAGE = json.loads((REPO_ROOT / "package.json").read_text(encoding="utf-8"))
SCRIPTS = PACKAGE["scripts"]


def test_the_backend_listens_only_on_127_0_0_1():
    assert "backend.dev:app --host 127.0.0.1" in SCRIPTS["dev:api"]
    assert "0.0.0.0" not in json.dumps(SCRIPTS)
    config = (REPO_ROOT / "e2e" / "playwright.config.ts").read_text(encoding="utf-8")
    assert "--host 127.0.0.1" in config and "0.0.0.0" not in config
    # live's address is in backend/serve.py, where --live means 127.0.0.1 (test_setups.py).
    assert SCRIPTS["live"].endswith(" --live")


def test_start_and_live_run_the_backend_against_supabase():
    assert SCRIPTS["build"] == "npm run build -w frontend"
    assert SCRIPTS["start"] == "uv run python -m backend.serve"
    assert SCRIPTS["live"] == (
        "npm run build && uv run --env-file .env python -m backend.serve --live"
    )
    assert "local" not in PACKAGE["description"]


def test_render_builds_starts_and_checks_health_on_the_free_plan():
    render = (REPO_ROOT / "render.yaml").read_text(encoding="utf-8")
    assert "type: web" in render and "plan: free" in render
    assert "buildCommand: npm ci && npm run build" in render
    assert "startCommand: npm start" in render
    assert "healthCheckPath: /api/health" in render
    # The settings are entered in Render. The file names them and holds no values.
    assert re.findall(r"- key: (\w+)\n\s+sync: false", render) == [
        "DATABASE_URL",
        "SUPABASE_URL",
        "SUPABASE_PUBLISHABLE_KEY",
        "TEAM_TIME_ZONE",
        "OPENROUTER_API_KEY",
        "OPENROUTER_MODEL",
    ]
    assert "value:" not in render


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
    assert SCRIPTS["test:e2e"].startswith("playwright test")


def test_the_unit_tests_measure_coverage():
    # The 80% floor itself is set in pyproject.toml and frontend/vite.config.ts.
    assert SCRIPTS["test:api"] == "uv run pytest --cov"
    frontend = json.loads((REPO_ROOT / "frontend" / "package.json").read_text(encoding="utf-8"))
    assert "vitest run --coverage" in frontend["scripts"]["test"]


def steps(script: str) -> list[str]:
    return re.findall(r'"npm:([^"]+)"', SCRIPTS[script])


def test_npm_run_check_runs_every_check_then_every_test():
    # Like npm test: one step at a time, every step even if one fails, failing if any failed.
    for script in ("check", "check:quick"):
        assert SCRIPTS[script].startswith("concurrently --max-processes 1 ")
        assert "--kill-others" not in SCRIPTS[script] and "--success" not in SCRIPTS[script]
    checks = [s for s in steps("check") if s.startswith("check:")]
    assert {c.split(":")[1] for c in checks} >= {"prettier", "eslint", "ruff", "tsc", "ty"}
    assert "check:gitleaks" in checks
    assert steps("check") == checks + ["test:web", "test:api", "test:e2e"]
    assert steps("check:quick") == checks + ["test:web", "test:api"]
    for check in checks:
        assert check in SCRIPTS


def test_install_dev_and_seed():
    assert SCRIPTS["postinstall"] == "uv sync"
    assert SCRIPTS["dev"].startswith("concurrently --kill-others")
    assert "--reload" not in SCRIPTS["dev:api"]
    # wait-on sends HEAD unless told otherwise, and /api/health answers only GET.
    assert "wait-on http-get://127.0.0.1:8000/api/health" in SCRIPTS["dev:web"]
    assert SCRIPTS["seed"] == "uv run python -m backend.seed"
    assert "python3" not in json.dumps(SCRIPTS) and "pip " not in json.dumps(SCRIPTS)
