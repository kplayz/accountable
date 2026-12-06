"""R25 and R26: who added each record and who last changed it, and when."""

from typing import Any

import pytest
from sqlalchemy import insert

from backend import db
from backend.db import activities, contacts, organizations, people
from backend.seed import MADE_UP_PEOPLE, MadeUpPerson
from backend.tests.conftest import ok

PRIYA, SAM, LENA, JORDAN = MADE_UP_PEOPLE

ADDED = "2026-12-01T09:00:00Z"
CHANGED = "2026-12-02T15:30:00Z"

# One edit for each kind of record, keyed by its address under /api.
EDITS = {
    "organizations": {"industry": "Healthcare"},
    "contacts": {"job_title": "CTO"},
    "deals": {"value": 60_000},
    "activities": {"description": "Called about the budget again"},
}

# What a request might send to pass itself off as someone else, or as another time.
FORGED = {
    "created_by": {"id": LENA.id, "name": "Lena Ortiz"},
    "updated_by": {"id": LENA.id, "name": "Lena Ortiz"},
    "created_at": "2020-01-01T00:00:00Z",
    "updated_at": "2020-01-01T00:00:00Z",
}


def ref(person: MadeUpPerson) -> dict[str, str]:
    """A person as the API sends them: by display name, or by email when there's none (R26)."""
    return {"id": person.id, "name": person.display_name or person.email}


def stamps(record: dict[str, Any]) -> dict[str, Any]:
    return {k: record[k] for k in ("created_by", "created_at", "updated_by", "updated_at")}


def added(person: MadeUpPerson, at: str = ADDED) -> dict[str, Any]:
    return {
        "created_by": ref(person),
        "created_at": at,
        "updated_by": ref(person),
        "updated_at": at,
    }


def changed(adder: MadeUpPerson, changer: MadeUpPerson, at: str = CHANGED) -> dict[str, Any]:
    return {**added(adder), "updated_by": ref(changer), "updated_at": at}


@pytest.fixture
def clock(monkeypatch: pytest.MonkeyPatch):
    """Sets the time the stamps record, so no test waits for the clock (Q11). Starts at ADDED."""

    def set_to(moment: str) -> None:
        monkeypatch.setattr(db, "utcnow", lambda: moment)

    set_to(ADDED)
    return set_to


@pytest.fixture
def one_of_each(clock, make_org, make_contact, make_deal, log_activity) -> dict[str, dict]:
    """One record of each kind, added by Priya at ADDED."""
    org = make_org()
    contact = make_contact(organization=org)
    deal = make_deal(org, main_contact=contact)
    activity = log_activity(deal=deal, follow_up_date="2026-12-10")
    return {"organizations": org, "contacts": contact, "deals": deal, "activities": activity}


@pytest.fixture
def later_as(clock, sign_in_as):
    """Moves the clock on to CHANGED and signs in as someone else."""

    def switch(person: MadeUpPerson) -> None:
        clock(CHANGED)
        sign_in_as(person)

    return switch


def read(client, kind: str, record: dict) -> dict:
    """The record as saved, read back through the API."""
    if kind == "activities":
        entries = ok(client.get(f"/api/deals/{record['deal']['id']}/timeline"))
        return next(e for e in entries if e["id"] == record["id"])
    return ok(client.get(f"/api/{kind}/{record['id']}"))


def edit(client, kind: str, record: dict, body: dict) -> dict:
    return ok(client.patch(f"/api/{kind}/{record['id']}", json=body))


def move(client, deal: dict, stage: str, before: dict | None = None) -> dict:
    body = {"stage": stage, "before_id": before["id"] if before else None}
    return ok(client.post(f"/api/deals/{deal['id']}/move", json=body))


def test_adding_a_record_records_who_added_it_and_when(client, one_of_each):
    for kind, record in one_of_each.items():
        assert stamps(record) == added(PRIYA), kind
        assert stamps(read(client, kind, record)) == added(PRIYA), kind


def test_every_record_and_entry_the_api_sends_says_who_added_it(client, one_of_each):
    org, contact, deal = (one_of_each[k] for k in ("organizations", "contacts", "deals"))
    org_page = ok(client.get(f"/api/organizations/{org['id']}"))
    sent = [
        *ok(client.get("/api/organizations")),
        *ok(client.get("/api/contacts")),
        *ok(client.get("/api/deals")),
        *org_page["contacts"],
        *org_page["deals"],
        *ok(client.get(f"/api/contacts/{contact['id']}"))["main_contact_deals"],
        *ok(client.get(f"/api/organizations/{org['id']}/timeline")),
        *ok(client.get(f"/api/contacts/{contact['id']}/timeline")),
        *ok(client.get(f"/api/deals/{deal['id']}/timeline")),
    ]
    assert len(sent) == 9
    assert all(stamps(record) == added(PRIYA) for record in sent)


def test_an_edit_records_who_last_changed_it_and_when(client, one_of_each, later_as):
    later_as(SAM)
    for kind, record in one_of_each.items():
        assert stamps(edit(client, kind, record, EDITS[kind])) == changed(PRIYA, SAM), kind
        assert stamps(read(client, kind, record)) == changed(PRIYA, SAM), kind


def test_an_edit_that_changes_nothing_leaves_last_changed_alone(client, one_of_each, later_as):
    later_as(SAM)
    for kind, record in one_of_each.items():
        same = {field: record[field] for field in EDITS[kind]}
        assert stamps(edit(client, kind, record, same)) == added(PRIYA), kind
        assert stamps(edit(client, kind, record, {})) == added(PRIYA), kind
    deal = one_of_each["deals"]
    unchanged = {"stage": deal["stage"], "organization_id": deal["organization"]["id"]}
    assert stamps(edit(client, "deals", deal, unchanged)) == added(PRIYA)


@pytest.mark.parametrize("how", ["dragged on the board", "edited in the form"])
def test_a_stage_change_is_made_by_whoever_changed_it_and_so_is_its_entry(
    client, make_org, make_deal, later_as, how
):
    deal = make_deal(make_org(), stage="proposal")
    later_as(SAM)
    if how == "dragged on the board":
        moved = move(client, deal, "negotiation")
    else:
        moved = edit(client, "deals", deal, {"stage": "negotiation"})
    assert stamps(moved) == changed(PRIYA, SAM)
    [entry] = ok(client.get(f"/api/deals/{deal['id']}/timeline"))
    assert entry["kind"] == "stage_change" and stamps(entry) == added(SAM, CHANGED)


def test_a_contact_who_becomes_a_customer_is_changed_by_whoever_won_the_deal(
    client, make_org, make_contact, make_deal, later_as
):
    org = make_org()
    dana = make_contact("Dana Reyes", org)
    deal = make_deal(org, stage="negotiation", main_contact=dana)
    later_as(SAM)
    move(client, deal, "won")
    became = ok(client.get(f"/api/contacts/{dana['id']}"))
    assert became["status"] == "customer" and stamps(became) == changed(PRIYA, SAM)
    entries = ok(client.get(f"/api/contacts/{dana['id']}/timeline"))
    assert {e["kind"] for e in entries} == {"stage_change", "became_customer"}
    assert all(stamps(e) == added(SAM, CHANGED) for e in entries)


def test_a_contact_who_becomes_a_customer_through_a_new_won_deal_is_changed_by_its_adder(
    client, make_org, make_contact, make_deal, later_as
):
    org = make_org()
    dana = make_contact("Dana Reyes", org)
    later_as(SAM)
    make_deal(org, stage="won", main_contact=dana)
    assert stamps(ok(client.get(f"/api/contacts/{dana['id']}"))) == changed(PRIYA, SAM)
    [entry] = ok(client.get(f"/api/contacts/{dana['id']}/timeline"))
    assert entry["kind"] == "became_customer" and stamps(entry) == added(SAM, CHANGED)


def test_a_main_contact_cleared_by_a_new_organization_is_a_change_r11(
    client, make_org, make_contact, make_deal, later_as
):
    harbor, fernhill = make_org("Harbor Health"), make_org("Fernhill Bank")
    deal = make_deal(harbor, main_contact=make_contact("Dana Reyes", harbor))
    later_as(SAM)
    moved = edit(client, "deals", deal, {"organization_id": fernhill["id"]})
    assert moved["main_contact"] is None and stamps(moved) == changed(PRIYA, SAM)


def test_a_main_contact_cleared_by_their_move_is_a_change_to_those_deals_r12(
    client, make_org, make_contact, make_deal, later_as
):
    harbor, fernhill = make_org("Harbor Health"), make_org("Fernhill Bank")
    dana, ann = make_contact("Dana Reyes", harbor), make_contact("Ann Lee", harbor)
    hers = make_deal(harbor, "Website rebuild", main_contact=dana)
    not_hers = make_deal(harbor, "Data audit", main_contact=ann)
    later_as(SAM)
    edit(client, "contacts", dana, {"organization_id": fernhill["id"]})
    cleared = ok(client.get(f"/api/deals/{hers['id']}"))
    assert cleared["main_contact"] is None and stamps(cleared) == changed(PRIYA, SAM)
    assert stamps(ok(client.get(f"/api/deals/{not_hers['id']}"))) == added(PRIYA)


def test_a_move_changes_only_that_deals_last_changed(client, make_org, make_deal, later_as):
    org = make_org()
    a, b, c = (make_deal(org, name, stage="proposal") for name in "ABC")
    before = {d["id"]: d["position"] for d in ok(client.get("/api/deals"))}
    later_as(SAM)

    assert stamps(move(client, a, "proposal", before=c)) == changed(PRIYA, SAM)
    after = {d["id"]: d for d in ok(client.get("/api/deals"))}
    for other in (b, c):
        assert after[other["id"]]["position"] != before[other["id"]]  # shifted to make room
        assert stamps(after[other["id"]]) == added(PRIYA)

    # Dropped where they already are, the cards haven't moved.
    assert stamps(move(client, c, "proposal", before=b)) == added(PRIYA)
    assert stamps(move(client, b, "proposal")) == added(PRIYA)


def test_a_follow_up_marked_done_and_not_done_is_a_change(
    client, make_contact, log_activity, later_as
):
    call = log_activity(make_contact(), follow_up_date="2026-12-10")
    later_as(SAM)
    assert stamps(edit(client, "activities", call, {"follow_up_done": True})) == changed(PRIYA, SAM)
    later_as(LENA)
    undone = edit(client, "activities", call, {"follow_up_done": False})
    assert stamps(undone) == changed(PRIYA, LENA)


def test_links_cleared_by_a_delete_change_nothing(
    client, make_org, make_contact, make_deal, later_as
):
    harbor, fernhill = make_org("Harbor Health"), make_org("Fernhill Bank")
    dana = make_contact("Dana Reyes", harbor)
    ann = make_contact("Ann Lee", fernhill)
    deal = make_deal(fernhill, main_contact=ann)
    later_as(SAM)

    ok(client.delete(f"/api/organizations/{harbor['id']}"), 204)  # R14
    kept = ok(client.get(f"/api/contacts/{dana['id']}"))
    assert kept["organization"] is None and stamps(kept) == added(PRIYA)

    ok(client.delete(f"/api/contacts/{ann['id']}"), 204)  # R15
    kept = ok(client.get(f"/api/deals/{deal['id']}"))
    assert kept["main_contact"] is None and stamps(kept) == added(PRIYA)


def test_a_request_cant_say_who_added_or_changed_a_record_or_when(
    client, clock, make_org, make_contact, make_deal, log_activity, later_as
):
    org = make_org(**FORGED)
    contact = make_contact(organization=org, **FORGED)
    deal = make_deal(org, **FORGED)
    activity = log_activity(deal=deal, **FORGED)
    made = {"organizations": org, "contacts": contact, "deals": deal, "activities": activity}
    later_as(SAM)
    for kind, record in made.items():
        assert stamps(record) == added(PRIYA), kind
        assert stamps(edit(client, kind, record, FORGED)) == added(PRIYA), kind
        edited = edit(client, kind, record, {**EDITS[kind], **FORGED})
        assert stamps(edited) == changed(PRIYA, SAM), kind


def test_records_from_before_sign_in_show_no_one_until_someone_changes_them(
    client, engine, later_as
):
    with engine.begin() as conn:
        org_id = conn.execute(
            insert(organizations)
            .values(name="Old Co", created_at=ADDED, updated_at=ADDED)
            .returning(organizations.c.id)
        ).scalar_one()
        contact_id = conn.execute(
            insert(contacts)
            .values(name="Old Contact", organization_id=org_id, created_at=ADDED, updated_at=ADDED)
            .returning(contacts.c.id)
        ).scalar_one()
        conn.execute(
            insert(activities).values(
                kind="note",
                contact_id=contact_id,
                description="From before sign-in",
                occurred_at=ADDED,
                created_at=ADDED,
                updated_at=ADDED,
            )
        )
    no_one = {"created_by": None, "created_at": ADDED, "updated_by": None, "updated_at": ADDED}
    assert stamps(ok(client.get(f"/api/organizations/{org_id}"))) == no_one
    [entry] = ok(client.get(f"/api/contacts/{contact_id}/timeline"))
    assert stamps(entry) == no_one

    later_as(SAM)
    edited = ok(client.patch(f"/api/organizations/{org_id}", json={"industry": "Retail"}))
    assert stamps(edited) == {**no_one, "updated_by": ref(SAM), "updated_at": CHANGED}


def test_a_person_with_no_display_name_shows_as_their_email(
    client, clock, sign_in_as, make_org, log_activity, make_contact
):
    sign_in_as(JORDAN)
    org = make_org()
    entry = log_activity(make_contact(organization=org))
    jordan = {"id": JORDAN.id, "name": "jordan@accountable.example"}
    assert org["created_by"] == org["updated_by"] == entry["created_by"] == jordan


def test_an_empty_display_name_shows_as_the_email(client, engine):
    with engine.begin() as conn:
        conn.execute(insert(people).values(id="blank", email="blank@example.com", display_name=""))
        org_id = conn.execute(
            insert(organizations)
            .values(name="Blank Co", **db.added_by("blank"))
            .returning(organizations.c.id)
        ).scalar_one()
    got = ok(client.get(f"/api/organizations/{org_id}"))
    assert got["created_by"] == {"id": "blank", "name": "blank@example.com"}


def test_the_dashboard_names_who_added_each_entry(client, clock, make_contact, log_activity):
    log_activity(make_contact(), follow_up_date="2026-12-05")
    board = ok(client.get("/api/dashboard"))
    [recent], [coming_up] = board["recent"], board["follow_ups"]["coming_up"]
    assert stamps(recent) == stamps(coming_up) == added(PRIYA)
