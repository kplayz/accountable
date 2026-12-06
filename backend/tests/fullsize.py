"""The full-size data set in Q3: 500 organizations, 2,000 contacts, 1,000 deals, 10,000 activities,
each added and last changed by one of the seed's made-up people, as the sample data is.

`uv run python -m backend.tests.fullsize` loads it into the database that ACCOUNTABLE_DB names,
for the browser speed test. It refuses to touch data/accountable.db.
"""

import os
import random
import sys
from dataclasses import replace
from datetime import UTC, date, datetime, time, timedelta
from pathlib import Path

from sqlalchemy import Connection, insert

from backend import migrate, settings
from backend.db import activities, contacts, deals, make_engine, organizations, people
from backend.seed import MADE_UP_PEOPLE, Team

ORGANIZATIONS = 500
CONTACTS = 2_000
DEALS = 1_000
ACTIVITIES = 10_000

STAGES = ["new", "qualified", "proposal", "negotiation", "won", "lost"]
WEIGHTS = [15, 15, 12, 10, 30, 18]
PROBABILITY = {"new": 10, "qualified": 25, "proposal": 50, "negotiation": 75, "won": 100, "lost": 0}


def stamp(day: date, hour: int) -> str:
    return datetime.combine(day, time(hour, 0), tzinfo=UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def build_fullsize(conn: Connection, today: date) -> None:
    """Bulk-insert the full-size data set into empty tables."""
    rng = random.Random(3)
    team = Team()  # its own random generator, so the rest of the data is as it was
    conn.execute(insert(people), [person._asdict() for person in MADE_UP_PEOPLE])
    conn.execute(
        insert(organizations),
        [
            {
                "id": i,
                "name": f"Organization {i:03d}",
                "website": f"https://org{i}.example",
                "industry": f"Industry {i % 10}",
                "notes": None,
                **team.stamps(),
            }
            for i in range(1, ORGANIZATIONS + 1)
        ],
    )
    contact_rows = []
    people_at: dict[int, list[int]] = {}
    for i in range(1, CONTACTS + 1):
        org = None if i % 100 == 0 else (i - 1) % ORGANIZATIONS + 1
        if org is not None:
            people_at.setdefault(org, []).append(i)
        contact_rows.append(
            {
                "id": i,
                "name": f"Person {i:04d}",
                "email": f"person{i}@org.example",
                "phone": "(206) 555-0100",
                "job_title": "Manager",
                "organization_id": org,
                "status": rng.choice(["lead", "qualified", "customer"]),
                **team.stamps(),
            }
        )
    conn.execute(insert(contacts), contact_rows)

    positions = {s: 0 for s in STAGES}
    deal_rows = []
    for i in range(1, DEALS + 1):
        stage = rng.choices(STAGES, WEIGHTS)[0]
        org = rng.randint(1, ORGANIZATIONS)
        close = today + timedelta(days=rng.randint(-330, 120))
        deal_rows.append(
            {
                "id": i,
                "name": f"Deal {i:04d}",
                "organization_id": org,
                "main_contact_id": rng.choice(people_at.get(org, [None])),
                "stage": stage,
                "value": rng.randint(20, 500) * 500,
                "probability": PROBABILITY[stage],
                "close_date": close,
                "position": positions[stage],
                "furthest_stage": "new" if stage == "lost" else stage,
                **team.stamps(),
            }
        )
        positions[stage] += 1
    conn.execute(insert(deals), deal_rows)

    activity_rows = []
    for i in range(1, ACTIVITIES + 1):
        on_deal = i % 2 == 0
        day = today - timedelta(days=rng.randint(1, 365))
        follow_up = day + timedelta(days=rng.randint(1, 20)) if i % 10 == 0 else None
        activity_rows.append(
            {
                "kind": rng.choice(["note", "call", "email"]),
                "contact_id": None if on_deal else rng.randint(1, CONTACTS),
                "deal_id": rng.randint(1, DEALS) if on_deal else None,
                "description": f"Activity {i}",
                "occurred_at": stamp(day, rng.randint(8, 17)),
                "follow_up_date": follow_up,
                "follow_up_done": bool(follow_up and follow_up < today - timedelta(days=7)),
                "from_stage": None,
                "to_stage": None,
                **team.stamps(),
            }
        )
    conn.execute(insert(activities), activity_rows)


def load(path: Path, today: date) -> None:
    engine = make_engine(replace(settings.local(), database=path))
    with migrate.changing_tables(engine) as conn:
        migrate.start_over(conn)
        build_fullsize(conn, today)
    engine.dispose()


def main() -> None:
    if not os.environ.get("ACCOUNTABLE_DB"):
        sys.exit(
            "Set ACCOUNTABLE_DB to the database to fill. This never fills data/accountable.db."
        )
    path = settings.db_path()
    if path == settings.DEFAULT_DB.resolve():
        sys.exit("Refusing to fill data/accountable.db with the full-size test data.")
    load(path, settings.today(settings.local()))
    print(
        f"Full-size data loaded: {ORGANIZATIONS} organizations, {CONTACTS} contacts, {DEALS} deals, "
        f"{ACTIVITIES} activities."
    )


if __name__ == "__main__":
    main()
