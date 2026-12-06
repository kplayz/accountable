"""Sample data (spec 3.8), dated from today and the same every time for the same day.

Run `uv run python -m backend.seed` (or `npm run seed`) to replace everything with it.
"""

import random
from collections import defaultdict
from datetime import date, datetime, time, timedelta
from itertools import pairwise
from typing import Any, NamedTuple

from sqlalchemy import Connection, Engine, bindparam, insert, update

from backend import migrate, settings
from backend.db import (
    activities,
    contacts,
    deals,
    make_engine,
    organizations,
    people,
    to_utc_text,
)
from backend.rules import FURTHEST_ORDER, STAGE_NAMES, USUAL_PROBABILITY


class MadeUpPerson(NamedTuple):
    id: str
    email: str
    display_name: str | None


# The sales team of the sample data (3.8), and the people the local stand-in signs in as (2.8).
# Their ids are fixed, so a reset keeps whoever is signed in signed in, and Supabase's random ones
# won't match them (Risk 18).
MADE_UP_PEOPLE = (
    MadeUpPerson("00000000-0000-4000-8000-000000000001", "priya@accountable.example", "Priya Shah"),
    MadeUpPerson("00000000-0000-4000-8000-000000000002", "sam@accountable.example", "Sam Okafor"),
    MadeUpPerson("00000000-0000-4000-8000-000000000003", "lena@accountable.example", "Lena Ortiz"),
    # No display name, so their records show the email and their initials come from it (R26).
    MadeUpPerson("00000000-0000-4000-8000-000000000004", "jordan@accountable.example", None),
)


class Team:
    """Which of the made-up people added and last changed each record (R25).

    It has a random generator of its own, so choosing people leaves the rest of the sample data as
    it was.
    """

    def __init__(self) -> None:
        self.rng = random.Random(25)
        self.ids = [person.id for person in MADE_UP_PEOPLE]

    def stamps(self) -> dict[str, str]:
        """Who added a record, and who last changed it: mostly the same person, sometimes not."""
        added = self.rng.choice(self.ids)
        changed = added if self.rng.random() < 0.7 else self.rng.choice(self.ids)
        return {"created_by": added, "updated_by": changed}


# (name, industry, notes). The first one in each industry is listed in the mockups.
ORGANIZATIONS = [
    (
        "Harbor Health",
        "Healthcare",
        "Regional hospital group with eight sites. Prefers phased projects.",
    ),
    ("Westbrook Clinics", "Healthcare", None),
    ("Lumen Dental Group", "Healthcare", None),
    ("Larkspur Retail", "Retail", "Fashion retailer with 40 stores and a growing online shop."),
    ("Copperline Outfitters", "Retail", None),
    ("Maple and Main Grocers", "Retail", None),
    ("Fernhill Bank", "Finance", "Buys through a formal tender. Budgets are set in October."),
    ("Oakridge Credit Union", "Finance", None),
    ("Stonegate Insurance", "Finance", None),
    ("Tallis Manufacturing", "Manufacturing", "Two plants. The IT lead is new this year."),
    ("Ironvale Fabrication", "Manufacturing", None),
    ("Bluewater Plastics", "Manufacturing", None),
    ("Quillfield Schools", "Education", "A district of twelve schools."),
    ("Ashford Community College", "Education", None),
    ("Brightpath Tutoring", "Education", None),
    ("Coldwater Logistics", "Logistics", "Our largest account by number of deals."),
    ("Swiftlane Freight", "Logistics", None),
    ("Portside Warehousing", "Logistics", None),
    ("Northgate Hotels", "Hospitality", "Six hotels. Decisions go through the group office."),
    ("Saltmarsh Inn Group", "Hospitality", None),
    ("Ember and Oak Restaurants", "Hospitality", None),
    ("Riverside Food Bank", "Non-profit", "Grant funded. Projects need to fit the grant calendar."),
    ("Greenway Trust", "Non-profit", None),
    ("Open Doors Housing", "Non-profit", None),
    ("Pinecrest Software", "Software", "Fast to decide, small budgets."),
    ("Tidewell Labs", "Software", None),
    ("Kitefin Analytics", "Software", None),
    ("Brightmoor Energy", "Energy", None),
    ("Sunfield Solar", "Energy", None),
    ("Northwind Utilities", "Energy", None),
]

# People who appear in the mockups, at the organizations named there.
NAMED_CONTACTS = {
    "Harbor Health": [("Dana Reyes", "Head of Digital")],
    "Westbrook Clinics": [("Omar Haddad", "IT Director")],
    "Fernhill Bank": [("Priya Natarajan", "Chief Data Officer")],
    "Coldwater Logistics": [("Marcus Bell", "Operations Director")],
    "Larkspur Retail": [("Lena Fischer", "Head of Ecommerce")],
}

FIRST_NAMES = [
    "Alex",
    "Amara",
    "Ben",
    "Carla",
    "Chen",
    "Daniel",
    "Elena",
    "Emeka",
    "Farah",
    "Gabriel",
    "Grace",
    "Hana",
    "Isaac",
    "Jade",
    "Jonas",
    "Kara",
    "Kenji",
    "Laura",
    "Leo",
    "Maya",
    "Mateo",
    "Nadia",
    "Noah",
    "Olivia",
    "Owen",
    "Paula",
    "Rafael",
    "Rosa",
    "Sam",
    "Sara",
    "Tariq",
    "Tessa",
    "Victor",
    "Wendy",
    "Yusuf",
    "Zoe",
    "Ines",
    "Felix",
    "Anika",
    "Hugo",
]
LAST_NAMES = [
    "Abbott",
    "Alvarez",
    "Bauer",
    "Brennan",
    "Castillo",
    "Chang",
    "Dalton",
    "Doyle",
    "Ekwueme",
    "Ferreira",
    "Garner",
    "Hale",
    "Ishikawa",
    "Jensen",
    "Kaur",
    "Keller",
    "Lindqvist",
    "Lowe",
    "Mendes",
    "Murphy",
    "Novak",
    "Okafor",
    "Park",
    "Quinn",
    "Rossi",
    "Sato",
    "Schmidt",
    "Silva",
    "Thornton",
    "Varga",
    "Walsh",
    "Weber",
    "Yilmaz",
    "Zielinski",
]
JOB_TITLES = [
    "Operations Manager",
    "IT Manager",
    "Finance Director",
    "Procurement Lead",
    "Head of Marketing",
    "Project Manager",
    "CTO",
    "Office Manager",
    "Data Analyst",
    "Chief Executive",
    "Head of Customer Service",
    "Systems Administrator",
    "Programme Director",
    "COO",
]
FREELANCERS = [
    ("Jordan Avery", "Independent consultant"),
    ("Mira Solberg", "Freelance designer"),
    ("Theo Barrett", "Freelance developer"),
]
AREA_CODES = ["206", "312", "415", "512", "617", "303", "503", "718", "404", "612"]

# (name, organization, stage). Open and recent deals follow the mockup's board.
DEALS = [
    ("Donor CRM setup", "Riverside Food Bank", "new"),
    ("Website accessibility audit", "Northgate Hotels", "new"),
    ("Cloud cost review", "Brightmoor Energy", "new"),
    ("Ecommerce replatform", "Larkspur Retail", "new"),
    ("Staff training program", "Quillfield Schools", "new"),
    ("Supply chain dashboard", "Coldwater Logistics", "new"),
    ("Data warehouse design", "Fernhill Bank", "new"),
    ("Booking engine integration", "Northgate Hotels", "qualified"),
    ("Managed security retainer", "Oakridge Credit Union", "qualified"),
    ("Product analytics setup", "Pinecrest Software", "qualified"),
    ("Warehouse scanning rollout", "Coldwater Logistics", "qualified"),
    ("Patient portal refresh", "Westbrook Clinics", "qualified"),
    ("Grant reporting tool", "Riverside Food Bank", "qualified"),
    ("Plant maintenance app", "Tallis Manufacturing", "qualified"),
    ("Learning platform rollout", "Quillfield Schools", "proposal"),
    ("Security review", "Oakridge Credit Union", "proposal"),
    ("Fleet tracking pilot", "Coldwater Logistics", "proposal"),
    ("Data platform migration", "Larkspur Retail", "proposal"),
    ("Website rebuild", "Harbor Health", "proposal"),
    ("Cloud migration phase 2", "Westbrook Clinics", "proposal"),
    ("Brand site refresh", "Pinecrest Software", "negotiation"),
    ("Analytics retainer", "Northgate Hotels", "negotiation"),
    ("IT support retainer", "Coldwater Logistics", "negotiation"),
    ("ERP upgrade", "Tallis Manufacturing", "negotiation"),
    ("Risk model review", "Fernhill Bank", "negotiation"),
    # Won in the last 30 days, then earlier
    ("Cloud migration phase 1", "Westbrook Clinics", "won"),
    ("Payments integration", "Larkspur Retail", "won"),
    ("Volunteer app", "Riverside Food Bank", "won"),
    ("Cyber awareness training", "Oakridge Credit Union", "won"),
    ("Reporting retainer", "Harbor Health", "won"),
    ("Help desk outsourcing", "Ironvale Fabrication", "won"),
    ("Network refresh", "Quillfield Schools", "won"),
    ("Backup and recovery plan", "Stonegate Insurance", "won"),
    ("Customer portal build", "Swiftlane Freight", "won"),
    ("Inventory forecasting model", "Maple and Main Grocers", "won"),
    ("Loyalty program app", "Copperline Outfitters", "won"),
    ("Point of sale upgrade", "Larkspur Retail", "won"),
    ("Claims processing automation", "Stonegate Insurance", "won"),
    ("Compliance audit support", "Fernhill Bank", "won"),
    ("Scheduling system rollout", "Lumen Dental Group", "won"),
    ("Student records migration", "Ashford Community College", "won"),
    ("Route optimization study", "Coldwater Logistics", "won"),
    ("Energy usage dashboard", "Northwind Utilities", "won"),
    ("Smart meter integration", "Northwind Utilities", "won"),
    ("Solar monitoring app", "Sunfield Solar", "won"),
    ("Guest wifi upgrade", "Saltmarsh Inn Group", "won"),
    ("Fundraising site rebuild", "Greenway Trust", "won"),
    ("API platform build", "Tidewell Labs", "won"),
    ("QA automation retainer", "Kitefin Analytics", "won"),
    ("Office 365 migration", "Harbor Health", "won"),
    ("Device management rollout", "Tallis Manufacturing", "won"),
    ("Telehealth pilot", "Westbrook Clinics", "won"),
    ("Lab results portal", "Harbor Health", "won"),
    ("Teacher training portal", "Quillfield Schools", "won"),
    ("Freight billing integration", "Portside Warehousing", "won"),
    # Lost in the last 30 days, then earlier
    ("Mobile app MVP", "Pinecrest Software", "lost"),
    ("Kiosk software", "Northgate Hotels", "lost"),
    ("HR system selection", "Tallis Manufacturing", "lost"),
    ("Intranet redesign", "Brightmoor Energy", "lost"),
    ("Online enrollment form", "Brightpath Tutoring", "lost"),
    ("Menu ordering app", "Ember and Oak Restaurants", "lost"),
    ("Volunteer scheduling tool", "Open Doors Housing", "lost"),
    ("DevOps pipeline setup", "Tidewell Labs", "lost"),
    ("Data privacy review", "Kitefin Analytics", "lost"),
    ("Marketing site refresh", "Copperline Outfitters", "lost"),
    ("Quality tracking system", "Bluewater Plastics", "lost"),
    ("Shop floor tablets", "Ironvale Fabrication", "lost"),
    ("Fraud detection review", "Oakridge Credit Union", "lost"),
    ("Loan origination upgrade", "Fernhill Bank", "lost"),
    ("Donor analytics retainer", "Riverside Food Bank", "lost"),
]

LATE = {  # open deals whose close date has passed: days before today
    "Booking engine integration": 9,
    "Learning platform rollout": 13,
    "Brand site refresh": 20,
    "Analytics retainer": 6,
}
# Days from today to the close date for the other open deals, by stage.
OPEN_CLOSE_RANGE = {
    "new": (55, 135),
    "qualified": (40, 120),
    "proposal": (14, 90),
    "negotiation": (8, 30),
}
RECENT_WON = 4  # the first four won deals closed in the last 30 days
RECENT_LOST = 3
# How many of the other 26 won deals closed in each month of the window, oldest month first.
WON_PER_MONTH = [2, 1, 3, 2, 3, 2, 3, 2, 4, 3, 1]
OLDER_LOST = 12

NOTES = [
    "Wants a fixed-price option for phase one",
    "Budget approved for Q1, waiting on procurement",
    "Asked for references from similar projects",
    "New IT lead starts next month",
    "Prefers to start after the busy season",
    "Shared the draft timeline internally",
    "Legal is reviewing our standard terms",
    "Happy with the pilot so far",
    "Comparing us with two other suppliers",
    "Needs sign-off from the board",
]
CALLS = [
    "Talked through the phase two scope",
    "Left a voicemail about the kickoff date",
    "Walked through the pricing options",
    "Discussed the support hours they need",
    "Quick check-in on the rollout",
    "Went through their current setup",
    "Agreed the next steps for the pilot",
]
EMAILS = [
    "Sent the updated rate card",
    "Sent the case study they asked for",
    "Shared the meeting notes",
    "Sent the statement of work for review",
    "Confirmed the workshop date",
    "Sent a summary of the options",
]
OVERDUE = [  # (description, days overdue, the deal or contact it's on)
    ("Send the revised proposal", 7, "Data platform migration"),
    ("Call back about the budget", 5, "Priya Natarajan"),
    ("Check the contract redlines", 3, "IT support retainer"),
    ("Share the case study", 2, "Marcus Bell"),
    ("Book the discovery workshop", 1, "Cloud cost review"),
]
COMING_UP = [  # (description, days from today, the deal or contact it's on)
    ("Follow up on the statement of work", 0, "Website rebuild"),
    ("Demo the reporting pack", 1, "Analytics retainer"),
    ("Intro call with the new IT lead", 4, "Dana Reyes"),
    ("Confirm the start date", 5, "ERP upgrade"),
    ("Send pricing options", 6, "Security review"),
    ("Quarterly check-in", 7, "Lena Fischer"),
]
DONE_FOLLOW_UPS = [
    "Send the proposal",
    "Book a call with the finance team",
    "Send the contract",
    "Check in after the demo",
    "Share the project plan",
    "Confirm the budget",
]
MANUAL_ACTIVITIES = 300
DONE_FOLLOW_UP_COUNT = 30
# The deals whose main contact the mockups show.
NAMED_MAIN_CONTACTS = {"Website rebuild": "Dana Reyes", "Cloud migration phase 1": "Omar Haddad"}
# One insert of many activities needs every row to have the same columns, so each starts from these.
EMPTY_ACTIVITY = {
    "contact_id": None,
    "deal_id": None,
    "follow_up_date": None,
    "follow_up_done": False,
    "from_stage": None,
    "to_stage": None,
}


def slug(name: str) -> str:
    return "".join(ch for ch in name.lower() if ch.isalnum())


def local_time(day: date, hour: int, minute: int) -> str:
    """A time of day on this computer's clock, stored as UTC."""
    return to_utc_text(datetime.combine(day, time(hour, minute)).astimezone())


def add_months(day: date, months: int) -> date:
    index = day.year * 12 + day.month - 1 + months
    return date(index // 12, index % 12 + 1, 1)


def build(conn: Connection, today: date) -> dict[str, int]:
    """Write the sample data into empty tables. Returns how many of each record it wrote.

    Every random choice comes from one generator with a fixed seed, so the data is the same each
    time for the same day. That holds only while the choices happen in the same order: keep the
    order of these steps, and of the random calls inside each one.
    """
    rng = random.Random(2026)
    team = Team()
    conn.execute(insert(people), [person._asdict() for person in MADE_UP_PEOPLE])
    org_ids = insert_organizations(conn, team)
    contact_rows = pick_contacts(rng)
    deal_rows = pick_deals(rng, today)
    # Contacts go in first, so deals can name their main contacts.
    insert_contacts(conn, contact_rows, org_ids, team)
    status = pick_statuses(rng, [row["id"] for row in contact_rows])
    set_positions(deal_rows)
    stage_changes = insert_deals(conn, rng, today, deal_rows, contact_rows, org_ids, team)
    became_customers = settle_statuses(conn, rng, today, deal_rows, status)
    manual = pick_follow_ups(rng, today, deal_rows, contact_rows)
    manual += pick_history(rng, today, deal_rows, contact_rows, MANUAL_ACTIVITIES - len(manual))
    manual = [{**entry, **team.stamps()} for entry in manual]
    entries = stage_changes + became_customers + manual
    conn.execute(insert(activities), [{**EMPTY_ACTIVITY, **entry} for entry in entries])
    return {
        "organizations": len(ORGANIZATIONS),
        "contacts": len(contact_rows),
        "deals": len(deal_rows),
        "activities": len(manual),
    }


def time_on(rng: random.Random, today: date, day: date) -> str:
    """A time in working hours on that day, as stored UTC text. Today and later get 00:05 today."""
    if day >= today:
        return local_time(today, 0, 5)
    return local_time(day, rng.randint(8, 17), rng.choice(range(0, 60, 5)))


def insert_organizations(conn: Connection, team: Team) -> dict[str, int]:
    """Returns each organization's id by name."""
    org_ids: dict[str, int] = {}
    for name, industry, notes in ORGANIZATIONS:
        org_ids[name] = conn.execute(
            insert(organizations)
            .values(
                name=name,
                website=f"https://{slug(name)}.example",
                industry=industry,
                notes=notes,
                **team.stamps(),
            )
            .returning(organizations.c.id)
        ).scalar_one()
    return org_ids


def pick_contacts(rng: random.Random) -> list[dict[str, Any]]:
    """Three people at most organizations, two at three of them, and three freelancers."""
    names = [(first, last) for first in FIRST_NAMES for last in LAST_NAMES]
    rng.shuffle(names)
    used = {n for named in NAMED_CONTACTS.values() for n, _ in named}
    contact_rows: list[dict[str, Any]] = []
    for index, (org_name, *_rest) in enumerate(ORGANIZATIONS):
        team = list(NAMED_CONTACTS.get(org_name, []))
        size = 2 if index in (2, 14, 23) else 3
        while len(team) < size:
            first, last = names.pop()
            if f"{first} {last}" in used or any(first == n.split()[0] for n, _ in team):
                continue
            used.add(f"{first} {last}")
            team.append((f"{first} {last}", rng.choice(JOB_TITLES)))
        for full_name, title in team:
            first, last = full_name.split(" ", 1)
            contact_rows.append(
                {
                    "name": full_name,
                    "email": f"{first.lower()}.{slug(last)}@{slug(org_name)}.example",
                    "phone": f"({rng.choice(AREA_CODES)}) 555-01{rng.randint(0, 99):02d}",
                    "job_title": title,
                    "organization": org_name,
                }
            )
    for full_name, title in FREELANCERS:
        first, last = full_name.split(" ", 1)
        contact_rows.append(
            {
                "name": full_name,
                "email": f"{first.lower()}@{slug(last)}.example",
                "phone": f"({rng.choice(AREA_CODES)}) 555-01{rng.randint(0, 99):02d}",
                "job_title": title,
                "organization": None,
            }
        )
    return contact_rows


def pick_deals(rng: random.Random, today: date) -> list[dict[str, Any]]:
    """Each deal's close date, value, and the stages it went through to get where it is."""
    # Won deals rise over the year: more of them, and bigger, in later months.
    won_months = sorted((m for m, n in enumerate(WON_PER_MONTH) for _ in range(n)), reverse=True)
    lost_months = sorted((k * 11 // OLDER_LOST for k in range(OLDER_LOST)), reverse=True)
    won_seen = lost_seen = 0
    deal_rows: list[dict[str, Any]] = []
    for name, org_name, stage in DEALS:
        if stage in OPEN_CLOSE_RANGE:
            if name in LATE:
                close = today - timedelta(days=LATE[name])
            else:
                close = today + timedelta(days=rng.randint(*OPEN_CLOSE_RANGE[stage]))
            value = rng.randrange(20, 361) * 500
            last_move = today - timedelta(days=rng.randint(1, 45))
        elif stage == "won":
            if won_seen < RECENT_WON:
                close = today - timedelta(days=[1 if today.day > 1 else 0, 8, 15, 28][won_seen])
                rising = 1.0
            else:
                month = won_months[won_seen - RECENT_WON]
                close = day_in_month(rng, today, month)
                rising = month / 11
            won_seen += 1
            value = rng.randrange(40 + int(40 * rising), 111 + int(90 * rising)) * 500
            last_move = close
        else:
            if lost_seen < RECENT_LOST:
                close = today - timedelta(days=[3, 17, 24][lost_seen])
            else:
                close = day_in_month(rng, today, lost_months[lost_seen - RECENT_LOST])
            lost_seen += 1
            value = rng.randrange(20, 201) * 500
            last_move = close

        if stage == "lost":
            reached = rng.choice(
                ["new", "qualified", "qualified", "proposal", "proposal", "negotiation"]
            )
        else:
            reached = stage
        path = list(FURTHEST_ORDER[: FURTHEST_ORDER.index(reached) + 1])
        if stage == "lost":
            path.append("lost")
        created = last_move - timedelta(days=rng.randint(30, 120))
        deal_rows.append(
            {
                "name": name,
                "organization": org_name,
                "stage": stage,
                "value": value,
                "probability": USUAL_PROBABILITY[stage],
                "close_date": close,
                "furthest_stage": reached,
                "path": path,
                "created": created,
                "last_move": last_move,
            }
        )
    return deal_rows


def day_in_month(rng: random.Random, today: date, month_index: int) -> date:
    """A day in that month of the 12-month window, at least 31 days ago so the deal stays off the
    board. A month that's too recent for that gives way to the one before it."""
    window_start = add_months(today, -11)
    latest = today - timedelta(days=31)
    for m in range(month_index, -1, -1):
        start = add_months(window_start, m)
        end = min(add_months(window_start, m + 1) - timedelta(days=1), latest)
        if end >= start:
            return start + timedelta(days=rng.randint(0, (end - start).days))
    return window_start


def insert_contacts(
    conn: Connection, contact_rows: list[dict[str, Any]], org_ids: dict[str, int], team: Team
) -> None:
    """Insert the contacts as leads, and note each one's id on its row."""
    for row in contact_rows:
        org_name = row["organization"]
        row["id"] = conn.execute(
            insert(contacts)
            .values(
                name=row["name"],
                email=row["email"],
                phone=row["phone"],
                job_title=row["job_title"],
                organization_id=org_ids[org_name] if org_name else None,
                status="lead",
                **team.stamps(),
            )
            .returning(contacts.c.id)
        ).scalar_one()


def pick_statuses(rng: random.Random, contact_ids: list[int]) -> dict[int, str]:
    """The status each contact starts from. The freelancers are leads, but for one who's qualified."""
    status = {
        cid: rng.choice(["lead", "lead", "qualified", "qualified", "customer"])
        for cid in contact_ids
    }
    for freelancer in contact_ids[-3:]:
        status[freelancer] = "lead"
    status[contact_ids[-1]] = "qualified"
    return status


def set_positions(deal_rows: list[dict[str, Any]]) -> None:
    """Each column starts in close date order: soonest first while open, latest first once closed."""
    columns: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in deal_rows:
        columns[row["stage"]].append(row)
    for stage, rows in columns.items():
        rows.sort(key=lambda r: r["close_date"], reverse=stage in ("won", "lost"))
        for n, row in enumerate(rows):
            row["position"] = n


def insert_deals(
    conn: Connection,
    rng: random.Random,
    today: date,
    deal_rows: list[dict[str, Any]],
    contact_rows: list[dict[str, Any]],
    org_ids: dict[str, int],
    team: Team,
) -> list[dict[str, Any]]:
    """Insert the deals, most with a main contact from their organization.

    Returns the stage entries for how each deal got to its stage.
    """
    people_at: dict[str, list[int]] = defaultdict(list)
    for contact in contact_rows:
        if contact["organization"]:
            people_at[contact["organization"]].append(contact["id"])
    contact_id_of = {contact["name"]: contact["id"] for contact in contact_rows}

    entries: list[dict[str, Any]] = []
    for row in deal_rows:
        if row["name"] in NAMED_MAIN_CONTACTS:
            main = contact_id_of[NAMED_MAIN_CONTACTS[row["name"]]]
        elif rng.random() < 0.9:
            main = rng.choice(people_at[row["organization"]])
        else:
            main = None
        row["main_contact_id"] = main
        row["by"] = team.stamps()
        row["id"] = conn.execute(
            insert(deals)
            .values(
                name=row["name"],
                organization_id=org_ids[row["organization"]],
                main_contact_id=main,
                stage=row["stage"],
                value=row["value"],
                probability=row["probability"],
                close_date=row["close_date"],
                position=row["position"],
                furthest_stage=row["furthest_stage"],
                **row["by"],
            )
            .returning(deals.c.id)
        ).scalar_one()
        entries += stage_entries(rng, today, row)
    return entries


def stage_entries(rng: random.Random, today: date, deal: dict[str, Any]) -> list[dict[str, Any]]:
    """One entry for each move along the deal's path, spread evenly from when it was created to its
    last move.

    Whoever added the deal moved it along, apart from its last move, which was by whoever last
    changed it. Each entry is added by the person who made the move (R25).
    """
    moves = list(pairwise(deal["path"]))
    gap = (deal["last_move"] - deal["created"]).days
    entries: list[dict[str, Any]] = []
    for step, (from_stage, to_stage) in enumerate(moves, start=1):
        day = deal["created"] + timedelta(days=gap * step // len(moves))
        mover = deal["by"]["updated_by" if step == len(moves) else "created_by"]
        entries.append(
            {
                "created_by": mover,
                "updated_by": mover,
                "kind": "stage_change",
                "deal_id": deal["id"],
                "description": f"Moved from {STAGE_NAMES[from_stage]} to {STAGE_NAMES[to_stage]}",
                "occurred_at": time_on(rng, today, day),
                "from_stage": from_stage,
                "to_stage": to_stage,
            }
        )
    return entries


def settle_statuses(
    conn: Connection,
    rng: random.Random,
    today: date,
    deal_rows: list[dict[str, Any]],
    status: dict[int, str],
) -> list[dict[str, Any]]:
    """Save each contact's status now that the deals are in. Returns the "became a customer" entries.

    A lead who is the main contact of a deal at proposal or negotiation is qualified. R6: every main
    contact of a won deal is a customer, with the entry from their first win. Whoever moved that
    deal to Won made them a customer, so they added the entry and last changed the contact (R25).
    """
    first_win: dict[int, dict[str, Any]] = {}
    for deal in deal_rows:
        main = deal["main_contact_id"]
        if main is None:
            continue
        if deal["stage"] in ("proposal", "negotiation") and status[main] == "lead":
            status[main] = "qualified"
        if deal["stage"] == "won" and (
            main not in first_win or deal["last_move"] < first_win[main]["last_move"]
        ):
            first_win[main] = deal

    entries: list[dict[str, Any]] = []
    winner: dict[int, str] = {}
    for cid, deal in first_win.items():
        status[cid] = "customer"
        winner[cid] = deal["by"]["updated_by"]
        entries.append(
            {
                "created_by": winner[cid],
                "updated_by": winner[cid],
                "kind": "became_customer",
                "contact_id": cid,
                "description": f"Became a customer when {deal['name']} was won",
                "occurred_at": time_on(rng, today, deal["last_move"]),
            }
        )
    conn.execute(
        update(contacts)
        .where(contacts.c.id == bindparam("b_id"))
        .values(status=bindparam("b_status")),
        [{"b_id": cid, "b_status": s} for cid, s in status.items()],
    )
    conn.execute(
        update(contacts)
        .where(contacts.c.id == bindparam("b_id"))
        .values(updated_by=bindparam("b_by")),
        [{"b_id": cid, "b_by": person} for cid, person in winner.items()],
    )
    return entries


def pick_follow_ups(
    rng: random.Random,
    today: date,
    deal_rows: list[dict[str, Any]],
    contact_rows: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """The follow-ups waiting on the dashboard (5 overdue and 6 coming up), then some done ones."""
    deal_id_of = {deal["name"]: deal["id"] for deal in deal_rows}
    contact_id_of = {contact["name"]: contact["id"] for contact in contact_rows}
    contact_ids = [contact["id"] for contact in contact_rows]
    follow_ups: list[dict[str, Any]] = []

    waiting = [(text, -days, record) for text, days, record in OVERDUE] + COMING_UP
    for text, offset, record in waiting:
        logged = today - timedelta(days=rng.randint(max(1, 3 - offset), 10 - min(offset, 0)))
        row = {
            "kind": rng.choice(["call", "email", "note"]),
            "description": text,
            "occurred_at": time_on(rng, today, logged),
            "follow_up_date": today + timedelta(days=offset),
        }
        if record in deal_id_of:
            row["deal_id"] = deal_id_of[record]
        else:
            row["contact_id"] = contact_id_of[record]
        follow_ups.append(row)

    for _ in range(DONE_FOLLOW_UP_COUNT):
        logged = today - timedelta(days=rng.randint(20, 300))
        follow_ups.append(
            {
                "kind": rng.choice(["call", "email", "note"]),
                "description": rng.choice(DONE_FOLLOW_UPS),
                "contact_id": rng.choice(contact_ids),
                "occurred_at": time_on(rng, today, logged),
                "follow_up_date": logged + timedelta(days=rng.randint(2, 14)),
                "follow_up_done": True,
            }
        )
    return follow_ups


def pick_history(
    rng: random.Random,
    today: date,
    deal_rows: list[dict[str, Any]],
    contact_rows: list[dict[str, Any]],
    count: int,
) -> list[dict[str, Any]]:
    """Notes, calls and emails over the past year, on deals and on contacts."""
    contact_ids = [contact["id"] for contact in contact_rows]
    texts = {"note": NOTES, "call": CALLS, "email": EMAILS}
    history: list[dict[str, Any]] = []
    while len(history) < count:
        kind = rng.choice(["note", "call", "call", "email", "email"])
        row = {"kind": kind, "description": rng.choice(texts[kind])}
        if rng.random() < 0.6:
            deal = rng.choice(deal_rows)
            row["deal_id"] = deal["id"]
            day = day_during(rng, today, deal)
        else:
            day = today - timedelta(days=rng.randint(1, 365))
            row["contact_id"] = rng.choice(contact_ids)
        row["occurred_at"] = time_on(rng, today, day)
        history.append(row)
    return history


def day_during(rng: random.Random, today: date, deal: dict[str, Any]) -> date:
    """A day between the deal's creation and its last move, within the past year and before today."""
    start = max(deal["created"], today - timedelta(days=365))
    end = min(deal["last_move"], today - timedelta(days=1))
    if end <= start:
        return end
    return start + timedelta(days=rng.randint(0, (end - start).days))


def reset(engine: Engine, today: date) -> dict[str, int]:
    """Drop every table, the migrations' record included, then run the migrations and fill the
    tables, in one transaction.

    The transaction takes the write lock as it starts (BEGIN IMMEDIATE), as the app's saves do. With
    a plain BEGIN it reads which tables exist first, and a save the running app made in between
    failed the seed at once with "database is locked". Now that save and the seed take turns.
    """
    with migrate.changing_tables(engine) as conn:
        migrate.start_over(conn)
        return build(conn, today)


def main() -> None:
    setup = settings.local()
    engine = make_engine(setup)
    counts = reset(engine, settings.today(setup))
    engine.dispose()
    print(
        f"Sample data loaded: {counts['organizations']} organizations, {counts['contacts']} contacts, "
        f"{counts['deals']} deals, {counts['activities']} activities."
    )


if __name__ == "__main__":
    main()
