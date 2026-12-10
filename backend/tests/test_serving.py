"""3.13: against Supabase, the backend serves the built frontend as well as the API, so the app is
one web service with one address."""

import os
from collections.abc import Iterator
from dataclasses import replace
from pathlib import Path
from urllib.parse import quote

import pytest
from fastapi.testclient import TestClient

from backend import settings
from backend.main import create_app
from backend.settings import Setup
from backend.tests.conftest import local_client, sign_in

INDEX = "<!doctype html><title>Accountable</title>"


@pytest.fixture
def dist(tmp_path: Path) -> Path:
    """A built frontend, made by hand, as `npm run build` lays it out."""
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text(INDEX, encoding="utf-8")
    (dist / "favicon.svg").write_text("<svg/>", encoding="utf-8")
    (dist / "assets" / "index-a1b2.js").write_text("console.log(1)", encoding="utf-8")
    (dist / "assets" / "index-a1b2.css").write_text("body{}", encoding="utf-8")
    (dist / "assets" / "inter-latin.woff2").write_bytes(b"wOF2")
    (tmp_path / "secret.txt").write_text("not for the web", encoding="utf-8")
    return dist


@pytest.fixture
def served(engine, dist: Path) -> Iterator[TestClient]:
    """The app serving the built frontend, signed in as Priya Shah."""
    app = create_app(replace(settings.local(), frontend=dist))
    with local_client(app) as client:
        yield sign_in(client)
    app.state.engine.dispose()


@pytest.mark.parametrize(
    ("address", "media_type", "body"),
    [
        ("/assets/index-a1b2.js", "text/javascript", b"console.log(1)"),
        ("/assets/index-a1b2.css", "text/css", b"body{}"),
        ("/assets/inter-latin.woff2", "font/woff2", b"wOF2"),
        ("/favicon.svg", "image/svg+xml", b"<svg/>"),
    ],
)
def test_each_built_file_is_served_at_its_own_address(served, address, media_type, body):
    response = served.get(address)
    assert response.status_code == 200
    assert response.headers["content-type"].split(";")[0] == media_type
    assert response.content == body


@pytest.mark.parametrize("address", ["/", "/deals/12", "/pipeline", "/organizations/3/edit"])
def test_every_other_address_gets_the_app_s_page_so_the_browser_s_router_can_show_it(
    served, address
):
    response = served.get(address)
    assert response.status_code == 200
    assert response.text == INDEX
    assert response.headers["content-type"].startswith("text/html")
    # So a new deploy's page, which names new asset files, is picked up on the next load.
    assert response.headers["cache-control"] == "no-cache"


def test_the_api_s_routes_come_before_the_frontend(served):
    assert served.get("/api/health").json() == {"status": "ok"}
    assert served.get("/api/organizations").json() == []


@pytest.mark.parametrize("address", ["/api", "/api/nope", "/api/deals/12/nope"])
def test_an_unknown_api_address_is_a_json_404_and_not_the_page(served, address):
    response = served.get(address)
    assert response.status_code == 404
    assert response.json() == {"detail": "Not Found"}


def test_an_unknown_api_address_still_needs_sign_in(served):
    with local_client(served.app) as anonymous:
        assert anonymous.get("/api/nope").status_code == 401
        assert anonymous.get("/deals/12").text == INDEX  # the page itself is public


@pytest.mark.parametrize(
    "address",
    [
        "/assets/%2e%2e/%2e%2e/secret.txt",
        "/..%2fsecret.txt",
        "/assets/..%5c..%5csecret.txt",
    ],
)
def test_no_file_outside_the_built_frontend_is_served(served, address):
    response = served.get(address)
    assert response.status_code == 200
    assert response.text == INDEX


def test_no_file_is_served_by_its_full_path(served, dist):
    secret = dist.parent / "secret.txt"
    assert served.get("/" + quote(str(secret))).text == INDEX
    assert served.get("/" + quote(secret.as_posix())).text == INDEX


NETWORK_HOST = "attacker.invalid"


@pytest.fixture
def network_lookups(monkeypatch) -> list[str]:
    """Every path naming NETWORK_HOST that's looked up on disk, to check whether it's a file or
    where it leads. Each is refused instead of looked up, so a failing test reaches no network."""
    looked_up: list[str] = []

    def guarded(look_up):
        def guarding(path, *args, **kwargs):
            if NETWORK_HOST in str(path):
                looked_up.append(str(path))
                raise FileNotFoundError(path)
            return look_up(path, *args, **kwargs)

        return guarding

    for module, name in ((os, "stat"), (os, "lstat"), (os.path, "realpath")):
        monkeypatch.setattr(module, name, guarded(getattr(module, name)))
    return looked_up


@pytest.mark.parametrize(
    "address",
    [f"/%5C%5C{NETWORK_HOST}%5Cshare%5Cx", f"/%2F%2F{NETWORK_HOST}%2Fshare%2Fx"],
)
def test_a_network_path_in_the_address_is_never_looked_up(served, network_lookups, address):
    """On Windows, looking up \\\\host\\share connects to that host and offers it the user's Windows
    login. No sign-in is needed for the page, so any web page could send the browser to such an
    address while `npm run live` runs."""
    assert served.get(address).text == INDEX
    assert network_lookups == []


def test_without_a_built_frontend_the_start_stops_and_says_to_build_it(engine, tmp_path):
    with pytest.raises(RuntimeError, match="npm run build"):
        create_app(replace(settings.local(), frontend=tmp_path / "never-built"))


def test_the_local_setup_serves_no_frontend(client):
    """`npm run dev` serves the frontend from Vite, at its own address."""
    assert client.get("/deals/12").status_code == 404


@pytest.fixture
def on_render(engine, dist, db_file) -> Iterator[TestClient]:
    """The Supabase setup as Render runs it, on the test's SQLite database, with no sign-in."""
    render = Setup(
        sign_in="supabase",
        database=db_file,
        local_only=False,
        frontend=dist,
        supabase_url="https://abcd.supabase.example",
        publishable_key="sb_publishable_made-up",
    )
    app = create_app(render)
    with TestClient(app, base_url="https://accountable.onrender.com") as client:
        yield client
    app.state.engine.dispose()


def test_on_render_the_page_is_served_at_any_address(on_render):
    assert on_render.get("/deals/12").text == INDEX
    assert on_render.get("/assets/index-a1b2.js").text == "console.log(1)"
    assert on_render.get("/api/health").json() == {"status": "ok"}


@pytest.mark.parametrize("address", ["/docs", "/docs/oauth2-redirect", "/redoc", "/openapi.json"])
def test_on_render_the_api_s_docs_and_schema_are_off(on_render, address):
    """Q7: they sit outside /api, where nothing asks for a sign-in. Their addresses get the page."""
    response = on_render.get(address)
    assert response.status_code == 200
    assert response.text == INDEX


def test_locally_the_api_s_docs_and_schema_stay_on(client):
    assert client.get("/openapi.json").json()["info"]["title"] == "Accountable"
    assert client.get("/docs").status_code == 200
