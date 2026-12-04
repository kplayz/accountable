"""Spec 3.7 with a small hand-made data set. Today is 2026-12-03."""

import pytest

from backend.api.dashboard import add_months
from backend.tests.conftest import ok


@pytest.fixture
def data(client, make_org, make_contact, make_deal, log_activity):
    org = make_org()
    dana = make_contact("Dana Reyes", org)
    # Open deals. 1,001 x 25% twice is 500.5: rounded once that's 501, not 250 + 250.
    make_deal(org, "Open A", stage="qualified", value=1_001, close_date="2027-02-01")
    make_deal(
        org, "Open B", stage="qualified", value=1_001, close_date="2026-10-01"
    )  # late, still open
    make_deal(org, "Open C", stage="negotiation", value=20_000, close_date="2027-01-15")
    # Won: this month (one later this month), last month, earlier, and one 13 months back.
    make_deal(org, "Won Dec", stage="won", value=74_000, close_date="2026-12-01")
    make_deal(org, "Won Dec later", stage="won", value=6_000, close_date="2026-12-20")
    make_deal(org, "Won Nov", stage="won", value=50_000, close_date="2026-11-15")
    make_deal(org, "Won Nov end", stage="won", value=10_000, close_date="2026-11-30")
    make_deal(org, "Won Jan", stage="won", value=30_000, close_date="2026-01-01")
    make_deal(org, "Won too old", stage="won", value=99_000, close_date="2025-12-31")
    # Lost: one got to Proposal, one was created at Lost, one is too old to count.
    reached = make_deal(
        org, "Lost at proposal", stage="proposal", value=40_000, close_date="2026-09-10"
    )
    ok(client.post(f"/api/deals/{reached['id']}/move", json={"stage": "lost"}))
    make_deal(org, "Lost early", stage="lost", value=5_000, close_date="2026-05-05")
    make_deal(org, "Lost too old", stage="lost", value=7_000, close_date="2025-11-30")
    # Follow-ups
    log_activity(
        dana,
        description="Overdue recent",
        follow_up_date="2026-12-02",
        occurred_at="2026-11-25T10:00:00Z",
    )
    log_activity(
        dana,
        description="Overdue oldest",
        follow_up_date="2026-11-20",
        occurred_at="2026-11-10T10:00:00Z",
    )
    log_activity(
        dana,
        description="Due today",
        follow_up_date="2026-12-03",
        occurred_at="2026-11-26T10:00:00Z",
    )
    log_activity(
        dana,
        description="Due in 7 days",
        follow_up_date="2026-12-10",
        occurred_at="2026-11-27T10:00:00Z",
    )
    log_activity(
        dana,
        description="Due in 8 days",
        follow_up_date="2026-12-11",
        occurred_at="2026-11-28T10:00:00Z",
    )
    log_activity(
        dana,
        description="Done already",
        follow_up_date="2026-12-01",
        follow_up_done=True,
        occurred_at="2026-11-29T10:00:00Z",
    )
    return ok(client.get("/api/dashboard"))


def test_open_pipeline_and_expected_revenue_rounded_once(data):
    assert data["open"] == {"value": 22_002, "count": 3}
    assert data["expected"] == 501 + 15_000


def test_won_this_month_and_last_month(data):
    assert data["won_this_month"] == {"value": 80_000, "count": 2}
    assert data["won_last_month"] == {"value": 60_000, "count": 2}


def test_win_rate_counts_the_last_12_months(data):
    assert data["win_rate"] == {"won": 5, "lost": 2}


def test_no_closed_deals_gives_zero_and_zero(client, make_org, make_deal):
    make_deal(make_org(), stage="proposal")
    board = ok(client.get("/api/dashboard"))
    assert board["win_rate"] == {"won": 0, "lost": 0}
    assert board["won_this_month"] == {"value": 0, "count": 0}


def test_twelve_months_of_revenue_with_empty_months_as_zero(data):
    months = data["months"]
    assert [m["month"] for m in months] == [f"2026-{m:02d}" for m in range(1, 13)]
    by_month = {m["month"]: (m["revenue"], m["deals"]) for m in months}
    assert by_month["2026-12"] == (80_000, 2)
    assert by_month["2026-11"] == (60_000, 2)
    assert by_month["2026-01"] == (30_000, 1)
    assert by_month["2026-06"] == (0, 0)
    assert sum(m["deals"] for m in months) == 5  # the 13th month back is left out


def test_the_funnel_counts_each_deal_up_to_its_furthest_stage(data):
    funnel = {f["stage"]: (f["value"], f["count"]) for f in data["funnel"]}
    assert [f["stage"] for f in data["funnel"]] == [
        "new",
        "qualified",
        "proposal",
        "negotiation",
        "won",
    ]
    won = 74_000 + 6_000 + 50_000 + 10_000 + 30_000
    open_total = 1_001 + 1_001 + 20_000
    assert funnel["won"] == (won, 5)
    assert funnel["negotiation"] == (won + 20_000, 6)
    assert funnel["proposal"] == (won + 20_000 + 40_000, 7)
    assert funnel["qualified"] == (won + open_total + 40_000, 9)
    assert funnel["new"] == (won + open_total + 40_000 + 5_000, 10)


def test_follow_ups_in_order_with_the_seven_day_edge(data):
    assert [e["description"] for e in data["follow_ups"]["overdue"]] == [
        "Overdue oldest",
        "Overdue recent",
    ]
    assert [e["description"] for e in data["follow_ups"]["coming_up"]] == [
        "Due today",
        "Due in 7 days",
    ]
    assert data["follow_ups"]["overdue"][0]["contact"]["name"] == "Dana Reyes"


def test_recent_activity_is_the_latest_10_including_automatic_ones(
    client, data, make_contact, log_activity
):
    lena = make_contact("Lena Fischer")
    for day in range(1, 7):
        log_activity(
            lena,
            description=f"Old note {day}",
            kind="note",
            occurred_at=f"2026-10-0{day}T10:00:00Z",
        )
    recent = ok(client.get("/api/dashboard"))["recent"]  # 13 entries in all
    assert len(recent) == 10
    assert "Old note 1" not in [e["description"] for e in recent]
    assert recent[0]["kind"] == "stage_change"
    assert recent[0]["description"] == "Moved from Proposal to Lost"
    times = [e["occurred_at"] for e in recent]
    assert times == sorted(times, reverse=True)


def test_figures_follow_today(client, monkeypatch, make_org, make_deal):
    org = make_org()
    make_deal(org, "Won Jan 2027", stage="won", value=1_000, close_date="2027-01-01")
    monkeypatch.setenv("ACCOUNTABLE_TODAY", "2027-01-01")
    board = ok(client.get("/api/dashboard"))
    assert board["today"] == "2027-01-01"
    assert board["won_this_month"] == {"value": 1_000, "count": 1}
    assert board["months"][0]["month"] == "2026-02" and board["months"][-1]["month"] == "2027-01"


def test_add_months():
    from datetime import date

    assert add_months(date(2026, 12, 3), 1) == date(2027, 1, 1)
    assert add_months(date(2026, 12, 3), -11) == date(2026, 1, 1)
    assert add_months(date(2028, 2, 29), -1) == date(2028, 1, 1)
