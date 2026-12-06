"""Q3: at the full size, every request answers in under 300 ms, leaving the rest of the second for the browser."""

import time
from collections.abc import Iterator
from datetime import date

import pytest
from fastapi.testclient import TestClient

from backend.main import create_app
from backend.seed import MADE_UP_PEOPLE
from backend.tests import fullsize
from backend.tests.conftest import local_at, local_client, sign_in

BUDGET_SECONDS = 0.3


@pytest.fixture(scope="module")
def big(tmp_path_factory) -> Iterator[TestClient]:
    path = tmp_path_factory.mktemp("fullsize") / "full.db"
    fullsize.load(path, date(2026, 12, 3))
    app = create_app(local_at(path))
    with sign_in(local_client(app)) as client:
        yield client
    app.state.engine.dispose()


def timed(client: TestClient, method: str, path: str, **kwargs) -> float:
    client.request(method, path, **kwargs)  # warm up
    start = time.perf_counter()
    response = client.request(method, path, **kwargs)
    elapsed = time.perf_counter() - start
    assert response.status_code < 300, response.text
    return elapsed


def test_the_data_set_is_full_size(big):
    assert len(big.get("/api/organizations").json()) == 500
    assert len(big.get("/api/contacts").json()) == 2_000
    assert len(big.get("/api/deals").json()) == 1_000


@pytest.mark.parametrize(
    "path", ["/api/organizations", "/api/contacts", "/api/deals", "/api/deals/7/timeline"]
)
def test_every_record_names_its_people_so_the_reads_join_them(big, path):
    """So the reads below are timed with the people joined, as on real data (R25)."""
    rows = big.get(path).json()
    assert rows
    made_up = {person.id for person in MADE_UP_PEOPLE}
    for who in ("created_by", "updated_by"):
        assert {row[who]["id"] for row in rows if row[who]} <= made_up
        assert all(row[who] for row in rows)


@pytest.mark.parametrize(
    "path",
    [
        "/api/organizations",
        "/api/contacts",
        "/api/contacts?status=customer",
        "/api/deals",
        "/api/dashboard",
        "/api/organizations/7",
        "/api/organizations/7/timeline",
        "/api/contacts/7",
        "/api/contacts/7/timeline",
        "/api/deals/7",
        "/api/deals/7/timeline",
        "/api/organizations/7/delete-impact",
    ],
)
def test_every_read_is_quick(big, path):
    assert timed(big, "GET", path) < BUDGET_SECONDS


def test_a_move_is_quick(big):
    deals = big.get("/api/deals").json()
    won = sorted((d for d in deals if d["stage"] == "won"), key=lambda d: d["position"])
    moving = next(d for d in deals if d["stage"] == "proposal")
    start = time.perf_counter()
    response = big.post(
        f"/api/deals/{moving['id']}/move", json={"stage": "won", "before_id": won[0]["id"]}
    )
    elapsed = time.perf_counter() - start
    assert response.status_code == 200
    assert elapsed < BUDGET_SECONDS
