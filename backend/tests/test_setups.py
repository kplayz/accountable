"""3.13: the command decides the setup, never the settings that happen to be set. And R24: what
day it is."""

import json
import os
import re
from datetime import date, datetime
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy import func, select
from sqlalchemy.engine import make_url
from sqlalchemy.exc import OperationalError

from backend import dev, serve, settings
from backend.db import make_engine, organizations

# Made up, at a reserved domain that never resolves, so no test can reach Supabase by mistake.
SUPABASE = {
    "DATABASE_URL": (
        "postgresql://postgres.abcd:hunter2-secret@aws-0-eu-west-2.pooler.supabase.example:5432/postgres"
    ),
    "SUPABASE_URL": "https://abcd-secret.supabase.co",
    "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_secret-key",
}


@pytest.fixture
def supabase_settings(monkeypatch: pytest.MonkeyPatch) -> dict[str, str]:
    for name, value in SUPABASE.items():
        monkeypatch.setenv(name, value)
    return SUPABASE


def test_the_local_setup_ignores_supabase_settings(supabase_settings, db_file):
    setup = settings.local()
    assert setup.sign_in == "local"
    assert setup.database == db_file
    assert setup.local_only
    assert setup.frontend is None
    assert setup.supabase_url is None and setup.publishable_key is None


def test_the_supabase_setup_reads_its_three_settings(supabase_settings):
    setup = settings.supabase()
    assert setup.sign_in == "supabase"
    assert setup.supabase_url == "https://abcd-secret.supabase.co"
    assert setup.publishable_key == "sb_publishable_secret-key"
    assert setup.frontend == settings.REPO_ROOT / "frontend" / "dist"
    assert not setup.local_only  # Render: any host (Risk 11)
    assert settings.supabase(local_only=True).local_only  # npm run live: this computer only (Q7)


def test_supabase_s_connection_string_goes_to_psycopg_3(supabase_settings):
    """Risk 9: SQLAlchemy hands postgresql:// to psycopg2, which isn't installed."""
    database = settings.supabase().database
    assert isinstance(database, str)
    url = make_url(database)
    assert url.drivername == "postgresql+psycopg"
    assert url.password == "hunter2-secret"
    assert url.host == "aws-0-eu-west-2.pooler.supabase.example"


@pytest.mark.parametrize(
    ("given", "used"),
    [
        ("postgresql://u:p@h:5432/db", "postgresql+psycopg://u:p@h:5432/db"),
        ("postgres://u:p@h/db", "postgresql+psycopg://u:p@h/db"),
        ("postgresql+psycopg://u:p@h/db", "postgresql+psycopg://u:p@h/db"),
    ],
)
def test_the_scheme_rewrite(given, used):
    assert settings.psycopg_url(given) == used


def test_a_trailing_slash_on_supabase_url_is_dropped(supabase_settings, monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://abcd.supabase.co/")
    assert settings.supabase().supabase_url == "https://abcd.supabase.co"


@pytest.mark.parametrize("missing", list(SUPABASE))
@pytest.mark.parametrize("how", ["unset", "blank"])
def test_the_supabase_setup_refuses_to_start_without_a_setting(
    supabase_settings, monkeypatch, capsys, missing, how
):
    if how == "unset":
        monkeypatch.delenv(missing)
    else:
        monkeypatch.setenv(missing, "  ")
    with pytest.raises(SystemExit) as stopped:
        settings.supabase()
    message = str(stopped.value.code)
    assert missing in message
    for name, value in SUPABASE.items():
        assert value not in message
        assert "secret" not in message
        if name != missing:
            assert name not in message
    printed = capsys.readouterr()
    assert printed.out == "" and printed.err == ""


def test_with_no_settings_it_names_all_three(monkeypatch):
    for name in SUPABASE:
        monkeypatch.delenv(name, raising=False)
    with pytest.raises(SystemExit) as stopped:
        settings.supabase()
    assert str(stopped.value.code) == (
        "Can't start against Supabase. These settings aren't set: "
        "DATABASE_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY."
    )


def test_an_unknown_team_time_zone_stops_the_start(supabase_settings, monkeypatch):
    monkeypatch.setenv("TEAM_TIME_ZONE", "Mars/Olympus_Mons")
    with pytest.raises(SystemExit) as stopped:
        settings.supabase()
    assert "TEAM_TIME_ZONE" in str(stopped.value.code)
    assert "Mars" not in str(stopped.value.code)


def a_zone_on_another_day() -> str:
    """UTC+14 and UTC-12 are 26 hours apart, so at any moment one of them isn't on this computer's
    date."""
    for zone in ("Etc/GMT-14", "Etc/GMT+12"):
        if datetime.now(ZoneInfo(zone)).date() != date.today():
            return zone
    raise AssertionError("unreachable: the two zones are 26 hours apart")


def test_today_is_the_date_in_team_time_zone_where_it_is_set(monkeypatch):
    """R24: on Render, "today" is the team's date, not the server's."""
    monkeypatch.delenv("ACCOUNTABLE_TODAY")
    zone = a_zone_on_another_day()
    monkeypatch.setenv("TEAM_TIME_ZONE", zone)
    assert settings.today(settings.local()) == datetime.now(ZoneInfo(zone)).date() != date.today()


def test_without_team_time_zone_today_is_this_computer_s_date(monkeypatch):
    monkeypatch.delenv("ACCOUNTABLE_TODAY")
    assert settings.today(settings.local()) == date.today()


def test_the_tests_fixed_today_counts_only_in_the_local_setup(supabase_settings):
    assert settings.today(settings.local()) == date(2026, 12, 3)
    assert settings.today(settings.supabase()) == date.today()


# ".env" as a file's name, not as part of .env.example or process.env: the .env guard's pattern.
NAMES_THE_SETTINGS_FILE = re.compile(r"(?<![\w.-])\.env(?![\w-]|\.[\w-])")


def read(*parts: str) -> str:
    return settings.REPO_ROOT.joinpath(*parts).read_text(encoding="utf-8")


def test_only_npm_run_live_and_dev_py_name_the_settings_file():
    """3.13: `npm run live` reads .env, and `npm run dev` takes the OpenRouter lines from it
    (dev.py). The tests and `npm run seed` never read it, so they can't reach Supabase or a
    model, with the settings in .env or without them."""
    scripts = json.loads(read("package.json"))["scripts"]
    readers = [name for name, command in scripts.items() if NAMES_THE_SETTINGS_FILE.search(command)]
    assert readers == ["live"]
    frontend_scripts = json.loads(read("frontend", "package.json"))["scripts"]
    assert not any(NAMES_THE_SETTINGS_FILE.search(c) for c in frontend_scripts.values())
    backend = [
        path.relative_to(settings.REPO_ROOT).parts
        for path in (settings.REPO_ROOT / "backend").rglob("*.py")
        if "tests" not in path.parts and path.name != "dev.py"
    ]
    others = [
        ("pyproject.toml",),
        ("render.yaml",),
        ("e2e", "playwright.config.ts"),
        (".github", "workflows", "ci.yml"),
        ("frontend", "vite.config.ts"),
    ]
    for parts in backend + others:
        assert not NAMES_THE_SETTINGS_FILE.search(read(*parts)), "/".join(parts)
    # Vite reads .env files from its own folder, frontend/, unless told to look elsewhere.
    assert "envDir" not in read("frontend", "vite.config.ts")


def test_npm_run_seed_never_uses_database_url(supabase_settings, monkeypatch, db_file):
    """3.13: the seed fills the local database whatever is set, and never asks for Supabase."""
    from backend import seed

    monkeypatch.setenv("DATABASE_URL", "postgresql://seed:never@127.0.0.1:1/never")
    monkeypatch.setattr(
        settings, "supabase", lambda **_: pytest.fail("the seed asked for Supabase")
    )
    seed.main()
    engine = make_engine(settings.local())
    with engine.connect() as conn:
        assert conn.execute(select(func.count()).select_from(organizations)).scalar() == 30
    engine.dispose()
    assert json.loads(read("package.json"))["scripts"]["seed"] == "uv run python -m backend.seed"


def test_the_example_settings_name_the_three_with_placeholders():
    example = read(".env.example")
    settings_in_it = dict(re.findall(r"^([A-Z_]+)=(.*)$", example, re.MULTILINE))
    assert list(settings_in_it) == list(settings.SUPABASE_SETTINGS)
    assert all("<" in value for value in settings_in_it.values())


@pytest.fixture
def started(supabase_settings, monkeypatch) -> dict:
    """What `python -m backend.serve` starts, and where, with the app and the server stubbed."""
    found: dict = {}

    def create_app(setup):
        found["setup"] = setup
        return "the app"

    monkeypatch.setattr(serve, "create_app", create_app)
    monkeypatch.setattr(
        serve.uvicorn, "run", lambda app, host, port: found.update(app=app, host=host, port=port)
    )
    return found


def test_npm_start_runs_against_supabase_on_every_address_at_render_s_port(started, monkeypatch):
    monkeypatch.setenv("PORT", "10000")
    serve.main([])
    assert started["setup"].sign_in == "supabase"
    assert not started["setup"].local_only
    assert (started["app"], started["host"], started["port"]) == ("the app", "0.0.0.0", 10000)


def test_npm_start_without_render_s_port_refuses_to_listen_everywhere(started, monkeypatch):
    """Q7: on a computer, the backend listens only on 127.0.0.1. That's `npm run live`."""
    monkeypatch.delenv("PORT", raising=False)
    with pytest.raises(SystemExit) as stopped:
        serve.main([])
    assert "npm run live" in str(stopped.value.code)
    assert "host" not in started


def test_npm_run_live_runs_on_this_computer_only(started, monkeypatch):
    monkeypatch.setenv("PORT", "10000")
    serve.main(["--live"])
    assert started["setup"].sign_in == "supabase"
    assert started["setup"].local_only  # the host check (Q7)
    assert (started["host"], started["port"]) == ("127.0.0.1", 8080)


def test_a_database_it_cant_reach_stops_the_start_without_printing_the_url(
    supabase_settings, monkeypatch, capsys
):
    """Risk 10: a paused Supabase project shows as a failed start. The driver's own message can
    quote parts of DATABASE_URL, so it isn't printed."""

    def unreachable(_setup):
        reason = Exception('connection to "postgres.abcd" at pooler failed: hunter2-secret')
        raise OperationalError("SELECT 1", {}, reason)

    monkeypatch.setattr(serve, "create_app", unreachable)
    monkeypatch.setenv("PORT", "10000")
    with pytest.raises(SystemExit) as stopped:
        serve.main([])
    message = str(stopped.value.code)
    assert "DATABASE_URL" in message and "paused" in message
    assert "abcd" not in message and "hunter2" not in message
    printed = capsys.readouterr()
    assert printed.out == "" and printed.err == ""


OPENROUTER_KEY = "sk-or-v1-made-up-secret"


@pytest.fixture
def no_openrouter_settings(monkeypatch: pytest.MonkeyPatch) -> None:
    for name in settings.OPENROUTER_SETTINGS:
        monkeypatch.delenv(name, raising=False)


def test_the_local_setup_has_no_openrouter_key_even_when_one_is_set(monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", OPENROUTER_KEY)
    monkeypatch.setenv("OPENROUTER_MODEL", "some/model")
    setup = settings.local()
    assert setup.openrouter_key is None
    assert setup.openrouter_model == "openrouter/free"


def test_the_supabase_setup_reads_the_openrouter_settings(
    supabase_settings, no_openrouter_settings, monkeypatch
):
    assert settings.supabase().openrouter_key is None
    assert settings.supabase().openrouter_model == "openrouter/free"
    monkeypatch.setenv("OPENROUTER_API_KEY", f" {OPENROUTER_KEY} ")
    monkeypatch.setenv("OPENROUTER_MODEL", "some/model")
    setup = settings.supabase()
    assert (setup.openrouter_key, setup.openrouter_model) == (OPENROUTER_KEY, "some/model")
    assert OPENROUTER_KEY not in repr(setup)


@pytest.fixture
def settings_file(tmp_path, monkeypatch, no_openrouter_settings):
    """A made-up settings file, in place of the real one."""
    path = tmp_path / "settings"
    monkeypatch.setattr(dev, "SETTINGS_FILE", path)
    return path


def test_npm_run_dev_takes_only_the_openrouter_lines_from_the_settings_file(
    settings_file, monkeypatch, db_file
):
    for name in SUPABASE:
        monkeypatch.delenv(name, raising=False)
    lines = [f"{name}={value}" for name, value in SUPABASE.items()]
    lines += [f'OPENROUTER_API_KEY="{OPENROUTER_KEY}"', "export OPENROUTER_MODEL=some/model # mine"]
    settings_file.write_text("\n".join(lines), encoding="utf-8-sig")
    setup = dev.local_with_copilot()
    assert (setup.openrouter_key, setup.openrouter_model) == (OPENROUTER_KEY, "some/model")
    assert setup.sign_in == "local" and setup.database == db_file and setup.local_only
    assert setup.supabase_url is None and setup.publishable_key is None
    assert not any(name in os.environ for name in SUPABASE)


def test_npm_run_dev_prefers_the_environment_to_the_settings_file(settings_file, monkeypatch):
    settings_file.write_text("OPENROUTER_API_KEY=from-the-file", encoding="utf-8")
    monkeypatch.setenv("OPENROUTER_API_KEY", OPENROUTER_KEY)
    assert dev.local_with_copilot().openrouter_key == OPENROUTER_KEY


@pytest.mark.usefixtures("settings_file")
def test_npm_run_dev_needs_no_settings_file():
    setup = dev.local_with_copilot()
    assert (setup.openrouter_key, setup.openrouter_model) == (None, "openrouter/free")
