"""Sample data (spec 3.8), dated from today and the same every time for the same day.

Run `uv run python -m backend.seed` (or `npm run seed`) to replace everything with it.
"""

import random
from collections import defaultdict
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import Connection, Engine, bindparam, insert, update

from backend import settings
from backend.db import WRITES, activities, contacts, deals, make_engine, metadata, organizations, to_utc_text
from backend.rules import FURTHEST_ORDER, STAGE_NAMES, USUAL_PROBABILITY

# (name, industry, notes). The first one in each industry is listed in the mockups.
ORGANIZATIONS = [
    ("Harbor Health", "Healthcare", "Regional hospital group with eight sites. Prefers phased projects."),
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
    "Alex", "Amara", "Ben", "Carla", "Chen", "Daniel", "Elena", "Emeka", "Farah", "Gabriel",
    "Grace", "Hana", "Isaac", "Jade", "Jonas", "Kara", "Kenji", "Laura", "Leo", "Maya",
    "Mateo", "Nadia", "Noah", "Olivia", "Owen", "Paula", "Rafael", "Rosa", "Sam", "Sara",
    "Tariq", "Tessa", "Victor", "Wendy", "Yusuf", "Zoe", "Ines", "Felix", "Anika", "Hugo",
]
LAST_NAMES = [
    "Abbott", "Alvarez", "Bauer", "Brennan", "Castillo", "Chang", "Dalton", "Doyle", "Ekwueme",
    "Ferreira", "Garner", "Hale", "Ishikawa", "Jensen", "Kaur", "Keller", "Lindqvist", "Lowe",
    "Mendes", "Murphy", "Novak", "Okafor", "Park", "Quinn", "Rossi", "Sato", "Schmidt", "Silva",
    "Thornton", "Varga", "Walsh", "Weber", "Yilmaz", "Zielinski",
]
JOB_TITLES = [
    "Operations Manager", "IT Manager", "Finance Director", "Procurement Lead", "Head of Marketing",
    "Project Manager", "CTO", "Office Manager", "Data Analyst", "Chief Executive",
    "Head of Customer Service", "Systems Administrator", "Programme Director", "COO",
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
OPEN_CLOSE_RANGE = {"new": (55, 135), "qualified": (40, 120), "proposal": (14, 90), "negotiation": (8, 30)}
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


def slug(name: str) -> str:
    return "".join(ch for ch in name.lower() if ch.isalnum())


def local_time(day: date, hour: int, minute: int) -> str:
    """A time of day on this computer's clock, stored as UTC."""
    return to_utc_text(datetime.combine(day, time(hour, minute)).astimezone())


def add_months(day: date, months: int) -> date:
    index = day.year * 12 + day.month - 1 + months
    return date(index // 12, index % 12 + 1, 1)


def build(conn: Connection, today: date) -> dict[str, int]:
    """Write the sample data into empty tables. Returns how many of each record it wrote."""
    rng = random.Random(2026)
    window_start = add_months(today, -11)
    span = (today - window_start).days

    def at(day: date) -> str:
        if day >= today:
            return local_time(today, 0, 5)
        return local_time(day, rng.randint(8, 17), rng.choice(range(0, 60, 5)))

    # Organizations
    org_ids: dict[str, int] = {}
    for name, industry, notes in ORGANIZATIONS:
        org_ids[name] = conn.execute(
            insert(organizations).values(
                name=name, website=f"https://{slug(name)}.example", industry=industry, notes=notes
            )
        ).inserted_primary_key[0]

    # Contacts: three at most organizations, two at three of them, and three freelancers.
    people = [(f, l) for f in FIRST_NAMES for l in LAST_NAMES]
    rng.shuffle(people)
    used = {n for named in NAMED_CONTACTS.values() for n, _ in named}
    contact_rows: list[dict[str, Any]] = []
    for index, (org_name, *_rest) in enumerate(ORGANIZATIONS):
        team = list(NAMED_CONTACTS.get(org_name, []))
        size = 2 if index in (2, 14, 23) else 3
        while len(team) < size:
            first, last = people.pop()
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
    # Deals: dates, values, main contacts and how each one got to its stage.
    latest_old = today - timedelta(days=31)  # older closed deals stay off the board

    def day_in_month(month_index: int) -> date:
        """A day in that month of the 12-month window, at least 31 days ago."""
        for m in range(month_index, -1, -1):
            start = add_months(window_start, m)
            end = min(add_months(window_start, m + 1) - timedelta(days=1), latest_old)
            if end >= start:
                return start + timedelta(days=rng.randint(0, (end - start).days))
        return window_start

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
                close = day_in_month(month)
                rising = month / 11
            won_seen += 1
            value = rng.randrange(40 + int(40 * rising), 111 + int(90 * rising)) * 500
            last_move = close
        else:
            if lost_seen < RECENT_LOST:
                close = today - timedelta(days=[3, 17, 24][lost_seen])
            else:
                close = day_in_month(lost_months[lost_seen - RECENT_LOST])
            lost_seen += 1
            value = rng.randrange(20, 201) * 500
            last_move = close

        if stage == "lost":
            reached = rng.choice(["new", "qualified", "qualified", "proposal", "proposal", "negotiation"])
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

    # Contacts go in first, so deals can name their main contacts.
    contact_ids: list[int] = []
    for row in contact_rows:
        contact_ids.append(
            conn.execute(
                insert(contacts).values(
                    name=row["name"],
                    email=row["email"],
                    phone=row["phone"],
                    job_title=row["job_title"],
                    organization_id=org_ids[row["organization"]] if row["organization"] else None,
                    status="lead",
                )
            ).inserted_primary_key[0]
        )
    people_at: dict[str, list[int]] = defaultdict(list)
    for row, cid in zip(contact_rows, contact_ids):
        if row["organization"]:
            people_at[row["organization"]].append(cid)
    named_main = {"Website rebuild": "Dana Reyes", "Cloud migration phase 1": "Omar Haddad"}
    name_to_id = {row["name"]: cid for row, cid in zip(contact_rows, contact_ids)}

    status: dict[int, str] = {}
    for cid in contact_ids:
        status[cid] = rng.choice(["lead", "lead", "qualified", "qualified", "customer"])
    for freelancer in contact_ids[-3:]:
        status[freelancer] = "lead"
    status[contact_ids[-1]] = "qualified"

    # Each column starts in close date order: soonest first while open, latest first once closed.
    positions: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in deal_rows:
        positions[row["stage"]].append(row)
    for stage, rows in positions.items():
        rows.sort(key=lambda r: r["close_date"], reverse=stage in ("won", "lost"))
        for n, row in enumerate(rows):
            row["position"] = n

    automatic: list[dict[str, Any]] = []
    customers_from: dict[int, tuple[date, str]] = {}
    deal_ids: dict[str, int] = {}
    for row in deal_rows:
        team = people_at[row["organization"]]
        if row["name"] in named_main:
            main = name_to_id[named_main[row["name"]]]
        elif rng.random() < 0.9:
            main = rng.choice(team)
        else:
            main = None
        row["main_contact_id"] = main
        deal_id = conn.execute(
            insert(deals).values(
                name=row["name"],
                organization_id=org_ids[row["organization"]],
                main_contact_id=main,
                stage=row["stage"],
                value=row["value"],
                probability=row["probability"],
                close_date=row["close_date"],
                position=row["position"],
                furthest_stage=row["furthest_stage"],
            )
        ).inserted_primary_key[0]
        deal_ids[row["name"]] = deal_id
        row["id"] = deal_id

        moves = list(zip(row["path"], row["path"][1:]))
        for step, (from_stage, to_stage) in enumerate(moves, start=1):
            if step == len(moves):
                day = row["last_move"]
            else:
                gap = (row["last_move"] - row["created"]).days
                day = row["created"] + timedelta(days=gap * step // len(moves))
            automatic.append(
                {
                    "kind": "stage_change",
                    "contact_id": None,
                    "deal_id": deal_id,
                    "description": f"Moved from {STAGE_NAMES[from_stage]} to {STAGE_NAMES[to_stage]}",
                    "occurred_at": at(day),
                    "from_stage": from_stage,
                    "to_stage": to_stage,
                }
            )
            if to_stage == "won" and main is not None:
                first = customers_from.get(main)
                if first is None or day < first[0]:
                    customers_from[main] = (day, row["name"])
        if row["stage"] in ("proposal", "negotiation") and main is not None and status[main] == "lead":
            status[main] = "qualified"

    # R6: every main contact of a won deal is a customer, with the entry from their first win.
    for cid, (day, deal_name) in customers_from.items():
        status[cid] = "customer"
        automatic.append(
            {
                "kind": "became_customer",
                "contact_id": cid,
                "deal_id": None,
                "description": f"Became a customer when {deal_name} was won",
                "occurred_at": at(day),
                "from_stage": None,
                "to_stage": None,
            }
        )
    conn.execute(
        update(contacts).where(contacts.c.id == bindparam("b_id")).values(status=bindparam("b_status")),
        [{"b_id": cid, "b_status": s} for cid, s in status.items()],
    )

    # Notes, calls and emails over the past year, on contacts and on deals.
    manual: list[dict[str, Any]] = []
    deal_by_name = {r["name"]: r for r in deal_rows}

    def manual_row(kind: str, text: str, day: date, deal: dict | None, contact: int | None) -> dict:
        return {
            "kind": kind,
            "contact_id": contact,
            "deal_id": deal["id"] if deal else None,
            "description": text,
            "occurred_at": at(day),
            "follow_up_date": None,
            "follow_up_done": False,
        }

    def deal_day(deal: dict) -> date:
        start = max(deal["created"], today - timedelta(days=365))
        end = min(deal["last_move"], today - timedelta(days=1))
        if end <= start:
            return end
        return start + timedelta(days=rng.randint(0, (end - start).days))

    # The follow-ups waiting on the dashboard: 5 overdue and 6 coming up.
    follow_ups = [(text, -days, record) for text, days, record in OVERDUE] + list(COMING_UP)
    for text, offset, record in follow_ups:
        logged = today - timedelta(days=rng.randint(max(1, 3 - offset), 10 - min(offset, 0)))
        kind = rng.choice(["call", "email", "note"])
        if record in deal_by_name:
            row = manual_row(kind, text, logged, deal_by_name[record], None)
        else:
            row = manual_row(kind, text, logged, None, name_to_id[record])
        row["follow_up_date"] = today + timedelta(days=offset)
        manual.append(row)

    for _ in range(DONE_FOLLOW_UP_COUNT):
        logged = today - timedelta(days=rng.randint(20, 300))
        row = manual_row(
            rng.choice(["call", "email", "note"]),
            rng.choice(DONE_FOLLOW_UPS),
            logged,
            None,
            rng.choice(contact_ids),
        )
        row["follow_up_date"] = logged + timedelta(days=rng.randint(2, 14))
        row["follow_up_done"] = True
        manual.append(row)

    texts = {"note": NOTES, "call": CALLS, "email": EMAILS}
    while len(manual) < MANUAL_ACTIVITIES:
        kind = rng.choice(["note", "call", "call", "email", "email"])
        text = rng.choice(texts[kind])
        if rng.random() < 0.6:
            deal = rng.choice(deal_rows)
            manual.append(manual_row(kind, text, deal_day(deal), deal, None))
        else:
            day = today - timedelta(days=rng.randint(1, 365))
            manual.append(manual_row(kind, text, day, None, rng.choice(contact_ids)))

    for row in automatic:
        row.setdefault("follow_up_date", None)
        row.setdefault("follow_up_done", False)
    for row in manual:
        row.setdefault("from_stage", None)
        row.setdefault("to_stage", None)
    conn.execute(insert(activities), automatic + manual)

    return {
        "organizations": len(ORGANIZATIONS),
        "contacts": len(contact_rows),
        "deals": len(deal_rows),
        "activities": len(manual),
    }


def reset(engine: Engine, today: date) -> dict[str, int]:
    """Drop and recreate the tables, then fill them, in one transaction.

    The transaction takes the write lock as it starts (BEGIN IMMEDIATE), as the app's saves do. With
    a plain BEGIN it reads which tables exist first, and a save the running app made in between
    failed the seed at once with "database is locked". Now that save and the seed take turns.
    """
    with engine.connect() as conn:
        conn.execution_options(**{WRITES: True})
        with conn.begin():
            metadata.drop_all(conn)
            metadata.create_all(conn)
            return build(conn, today)


def main() -> None:
    engine = make_engine(settings.db_path())
    counts = reset(engine, settings.today())
    engine.dispose()
    print(
        f"Sample data loaded: {counts['organizations']} organizations, {counts['contacts']} contacts, "
        f"{counts['deals']} deals, {counts['activities']} activities."
    )


if __name__ == "__main__":
    main()
