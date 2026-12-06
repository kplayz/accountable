"""Spec 3.8: the sample data, its exact counts, its people, and the same data each run."""

import sqlite3
import threading
from collections.abc import Sequence
from datetime import date, timedelta
from itertools import pairwise

import pytest
from sqlalchemy import Row, event, select

from backend import settings
from backend.db import activities, contacts, deals, make_engine, organizations, people
from backend.main import create_app
from backend.rules import FURTHEST_ORDER, OPEN_STAGES
from backend.seed import MADE_UP_PEOPLE, add_months, reset
from backend.tests.conftest import local_at, local_client, sign_in

DAYS = [date(2026, 12, 3), date(2027, 1, 1), date(2026, 7, 31), date(2028, 2, 29)]


def load(db_file, today: date) -> dict[str, Sequence[Row]]:
    engine = make_engine(local_at(db_file))
    reset(engine, today)
    with engine.connect() as conn:
        data = {
            "people": conn.execute(select(people).order_by(people.c.id)).all(),
            "organizations": conn.execute(select(organizations).order_by(organizations.c.id)).all(),
            "contacts": conn.execute(select(contacts).order_by(contacts.c.id)).all(),
            "deals": conn.execute(select(deals).order_by(deals.c.id)).all(),
            "activities": conn.execute(select(activities).order_by(activities.c.id)).all(),
        }
    engine.dispose()
    return data


@pytest.fixture
def seeded(db_file):
    return load(db_file, date(2026, 12, 3))


def manual(data) -> list:
    return [a for a in data["activities"] if a.kind in ("note", "call", "email")]


def test_the_counts_in_3_8(seeded):
    assert len(seeded["organizations"]) == 30
    assert len(seeded["contacts"]) == 90
    assert len(seeded["deals"]) == 70
    assert len(manual(seeded)) == 300
    stages = [d.stage for d in seeded["deals"]]
    assert sum(s in OPEN_STAGES for s in stages) == 25
    assert stages.count("won") == 30
    assert stages.count("lost") == 15


def test_about_10_industries_and_example_websites(seeded):
    assert len({o.industry for o in seeded["organizations"]}) == 10
    for org in seeded["organizations"]:
        assert org.website.startswith("https://") and org.website.endswith(".example")
    for contact in seeded["contacts"]:
        assert contact.email.endswith(".example")


def test_every_status_and_three_freelancers(seeded):
    assert {c.status for c in seeded["contacts"]} == {"lead", "qualified", "customer"}
    assert sum(c.organization_id is None for c in seeded["contacts"]) == 3
    assert len({c.name for c in seeded["contacts"]}) == 90


def test_values_in_range_and_in_steps_of_500(seeded):
    for deal in seeded["deals"]:
        assert 10_000 <= deal.value <= 250_000
        assert deal.value % 500 == 0
        assert (
            deal.probability
            == {
                "new": 10,
                "qualified": 25,
                "proposal": 50,
                "negotiation": 75,
                "won": 100,
                "lost": 0,
            }[deal.stage]
        )


def test_main_contacts_work_at_their_deals_organization(seeded):
    org_of = {c.id: c.organization_id for c in seeded["contacts"]}
    for deal in seeded["deals"]:
        if deal.main_contact_id is not None:
            assert org_of[deal.main_contact_id] == deal.organization_id


def test_every_won_deals_main_contact_is_a_customer_with_an_entry(seeded):
    status = {c.id: c.status for c in seeded["contacts"]}
    customers = {
        d.main_contact_id for d in seeded["deals"] if d.stage == "won" and d.main_contact_id
    }
    assert customers
    for contact_id in customers:
        assert status[contact_id] == "customer"
    became = {a.contact_id for a in seeded["activities"] if a.kind == "became_customer"}
    assert became == customers
    for entry in seeded["activities"]:
        if entry.kind == "became_customer":
            assert entry.description.startswith("Became a customer when ")


def test_furthest_stages_match_the_stage_entries(seeded):
    moves: dict[int, list] = {}
    for a in seeded["activities"]:
        if a.kind == "stage_change":
            moves.setdefault(a.deal_id, []).append(a)
    for deal in seeded["deals"]:
        entries = sorted(moves.get(deal.id, []), key=lambda a: (a.occurred_at, a.id))
        reached = ["new"] + [a.to_stage for a in entries if a.to_stage != "lost"]
        assert deal.furthest_stage == max(reached, key=FURTHEST_ORDER.index), deal.name
        assert (entries[-1].to_stage if entries else "new") == deal.stage, deal.name
        for before, after in pairwise(entries):
            assert before.to_stage == after.from_stage
        if entries:
            assert entries[0].from_stage == "new"


def test_each_column_starts_in_close_date_order(seeded):
    for stage in ("new", "qualified", "proposal", "negotiation", "won", "lost"):
        column = sorted((d for d in seeded["deals"] if d.stage == stage), key=lambda d: d.position)
        dates = [d.close_date for d in column]
        newest_first = stage in ("won", "lost")
        assert dates == sorted(dates, reverse=newest_first), stage
        assert [d.position for d in column] == list(range(len(column)))


def test_revenue_won_rises_over_the_year(seeded):
    today = date(2026, 12, 3)
    window = add_months(today, -11)
    middle = add_months(window, 6)
    won = [d for d in seeded["deals"] if d.stage == "won"]
    first = sum(d.value for d in won if window <= d.close_date < middle)
    last = sum(d.value for d in won if middle <= d.close_date <= today)
    assert last > first
    assert all(window <= d.close_date <= today for d in won)


def test_activities_are_in_the_past_year_and_never_in_the_future(seeded):
    today = date(2026, 12, 3)
    for a in manual(seeded):
        day = date.fromisoformat(a.occurred_at[:10])
        assert today - timedelta(days=367) <= day <= today, a.description


def test_two_runs_on_the_same_day_give_the_same_data(db_file, tmp_path):
    def strip(rows):
        return [
            tuple(v for k, v in r._mapping.items() if k not in ("created_at", "updated_at"))
            for r in rows
        ]

    first = load(db_file, date(2026, 12, 3))
    second = load(tmp_path / "second.db", date(2026, 12, 3))
    for table in first:
        assert strip(first[table]) == strip(second[table]), table


@pytest.mark.parametrize("today", DAYS, ids=str)
def test_the_exact_counts_hold_on_awkward_days(db_file, monkeypatch, today):
    data = load(db_file, today)
    cutoff = today - timedelta(days=30)
    open_deals = [d for d in data["deals"] if d.stage in OPEN_STAGES]
    assert sum(d.close_date < today for d in open_deals) == 4
    assert all(d.close_date <= today + timedelta(days=150) for d in open_deals)
    assert sum(d.stage == "won" and d.close_date >= cutoff for d in data["deals"]) == 4
    assert sum(d.stage == "lost" and d.close_date >= cutoff for d in data["deals"]) == 3
    assert any(
        d.stage == "won" and today.replace(day=1) <= d.close_date <= today for d in data["deals"]
    )

    waiting = [a for a in data["activities"] if a.follow_up_date and not a.follow_up_done]
    assert sum(a.follow_up_date < today for a in waiting) == 5
    assert sum(today <= a.follow_up_date <= today + timedelta(days=7) for a in waiting) == 6
    assert len(waiting) == 11  # every other follow-up is done

    monkeypatch.setenv("ACCOUNTABLE_TODAY", today.isoformat())
    app = create_app(settings.local())
    with sign_in(local_client(app)) as client:
        board = client.get("/api/dashboard").json()
    app.state.engine.dispose()
    assert len(board["follow_ups"]["overdue"]) == 5
    assert len(board["follow_ups"]["coming_up"]) == 6
    assert board["won_this_month"]["count"] >= 1
    revenue = [m["revenue"] for m in board["months"]]
    assert sum(revenue[6:]) > sum(revenue[:6])
    assert [f["value"] for f in board["funnel"]] == sorted(
        (f["value"] for f in board["funnel"]), reverse=True
    )


def test_reset_replaces_existing_data(db_file):
    engine = make_engine(settings.local())
    reset(engine, date(2026, 12, 3))
    with engine.begin() as conn:
        conn.execute(organizations.insert().values(name="Added by hand"))
        conn.execute(deals.delete())
    reset(engine, date(2026, 12, 3))
    with engine.connect() as conn:
        names = conn.execute(select(organizations.c.name)).scalars().all()
        assert "Added by hand" not in names and len(names) == 30
        assert len(conn.execute(select(deals.c.id)).all()) == 70
    engine.dispose()


def another_connection_can_write(path) -> bool:
    """Whether a connection that doesn't wait could start writing to the database right now."""
    probe = sqlite3.connect(path, timeout=0, isolation_level=None)
    try:
        probe.execute("BEGIN IMMEDIATE")
        probe.execute("ROLLBACK")
        return True
    except sqlite3.OperationalError:  # database is locked
        return False
    finally:
        probe.close()


def test_reset_waits_for_a_save_the_running_app_makes_at_the_same_moment(client, db_file):
    """`npm run seed` works with the app running (3.8). The seed reads which tables exist before it
    drops them. If its transaction had started with a plain BEGIN and the app saved in between,
    SQLite failed the seed at once with "database is locked". So the seed holds the write lock
    from the start: just before its first drop, nothing else can start writing, and a save the app
    makes at that moment waits for the seed, then succeeds."""
    engine = make_engine(settings.local())
    reset(engine, date(2026, 12, 3))
    org_id = client.get("/api/organizations").json()[0]["id"]

    could_write: list[bool] = []
    statuses: list[int] = []
    saver = threading.Thread(
        target=lambda: statuses.append(
            client.patch(
                f"/api/organizations/{org_id}", json={"notes": "Saved during the seed"}
            ).status_code
        )
    )

    @event.listens_for(engine, "before_cursor_execute")
    def save_just_before_the_first_drop(_conn, _cursor, statement, *_args):
        if statement.lstrip().upper().startswith("DROP TABLE") and saver.ident is None:
            could_write.append(another_connection_can_write(db_file))
            saver.start()

    counts = reset(engine, date(2026, 12, 3))
    saver.join()
    engine.dispose()
    assert could_write == [False]
    assert counts["organizations"] == 30
    assert statuses == [200]


def test_the_four_made_up_people(seeded):
    """3.8: one of them has no display name, so their records show their email (R26)."""
    found = [(p.id, p.email, p.display_name) for p in seeded["people"]]
    assert found == [tuple(person) for person in MADE_UP_PEOPLE]
    assert [p.display_name for p in MADE_UP_PEOPLE].count(None) == 1
    assert all(p.email.endswith("@accountable.example") for p in MADE_UP_PEOPLE)


@pytest.mark.parametrize("table", ["organizations", "contacts", "deals", "activities"])
def test_every_record_names_who_added_and_last_changed_it(seeded, table):
    """R25 and 3.8: each one names one of the four, spread across all of them."""
    team = {person.id for person in MADE_UP_PEOPLE}
    rows = seeded[table]
    assert {row.created_by for row in rows} == team
    assert {row.updated_by for row in rows} == team
    assert any(row.created_by != row.updated_by for row in rows)


def test_automatic_entries_name_the_person_behind_the_change(seeded):
    """R25: a stage move is added by whoever moved the deal, and "became a customer" by whoever
    won the deal, who also last changed the contact."""
    deal_by_id = {deal.id: deal for deal in seeded["deals"]}
    deal_by_name = {deal.name: deal for deal in seeded["deals"]}
    contact_by_id = {contact.id: contact for contact in seeded["contacts"]}
    moves: dict[int, list] = {}
    for entry in seeded["activities"]:
        if entry.kind == "stage_change":
            moves.setdefault(entry.deal_id, []).append(entry)
    assert moves
    for deal_id, entries in moves.items():
        entries.sort(key=lambda e: (e.occurred_at, e.id))
        deal = deal_by_id[deal_id]
        assert entries[-1].created_by == deal.updated_by, deal.name  # the last move
        assert all(e.created_by == deal.created_by for e in entries[:-1]), deal.name

    became = [e for e in seeded["activities"] if e.kind == "became_customer"]
    assert became
    for entry in became:
        won = deal_by_name[
            entry.description.removeprefix("Became a customer when ")[: -len(" was won")]
        ]
        assert entry.created_by == won.updated_by
        assert contact_by_id[entry.contact_id].updated_by == won.updated_by


def test_reset_keeps_the_people_s_ids_and_the_stand_in_key(db_file):
    """3.8: whoever is signed in stays signed in, since the made-up people keep their ids and the
    stand-in's key beside the database is left alone."""
    key = db_file.parent / "stand-in-key.pem"
    key.write_bytes(b"the stand-in's key")
    first = load(db_file, date(2026, 12, 3))["people"]
    second = load(db_file, date(2026, 12, 3))["people"]
    assert [p.id for p in first] == [p.id for p in second] == [p.id for p in MADE_UP_PEOPLE]
    assert key.read_bytes() == b"the stand-in's key"


def test_the_seed_command_prints_its_summary(db_file, capsys):
    from backend.seed import main

    main()
    assert capsys.readouterr().out.strip() == (
        "Sample data loaded: 30 organizations, 90 contacts, 70 deals, 300 activities."
    )
    assert db_file.exists()
