"""R18 to R21: what each timeline shows, and in what order."""

from backend.tests.conftest import ok


def descriptions(client, path: str) -> list[str]:
    return [e["description"] for e in ok(client.get(path))]


def test_a_deals_timeline_shows_its_activities(
    client, make_org, make_contact, make_deal, log_activity
):
    org = make_org()
    dana = make_contact("Dana Reyes", org)
    deal = make_deal(org, main_contact=dana)
    log_activity(deal=deal, description="On the deal", occurred_at="2026-12-01T10:00:00Z")
    log_activity(contact=dana, description="On Dana", occurred_at="2026-12-02T10:00:00Z")
    assert descriptions(client, f"/api/deals/{deal['id']}/timeline") == ["On the deal"]


def test_a_contacts_timeline_includes_their_main_contact_deals(
    client, make_org, make_contact, make_deal, log_activity
):
    org = make_org()
    dana = make_contact("Dana Reyes", org)
    omar = make_contact("Omar Haddad", org)
    deal = make_deal(org, "Website rebuild", main_contact=dana)
    log_activity(deal=deal, description="Deal call", occurred_at="2026-12-01T10:00:00Z")
    log_activity(contact=dana, description="Dana note", occurred_at="2026-12-02T10:00:00Z")
    log_activity(contact=omar, description="Omar note", occurred_at="2026-12-02T11:00:00Z")
    assert descriptions(client, f"/api/contacts/{dana['id']}/timeline") == [
        "Dana note",
        "Deal call",
    ]
    assert descriptions(client, f"/api/contacts/{omar['id']}/timeline") == ["Omar note"]

    # R19: the deal's past activity moves with the main contact.
    ok(client.patch(f"/api/deals/{deal['id']}", json={"main_contact_id": omar["id"]}))
    assert descriptions(client, f"/api/contacts/{dana['id']}/timeline") == ["Dana note"]
    assert descriptions(client, f"/api/contacts/{omar['id']}/timeline") == [
        "Omar note",
        "Deal call",
    ]


def test_an_organizations_timeline_includes_its_contacts_and_deals(
    client, make_org, make_contact, make_deal, log_activity
):
    harbor = make_org()
    fernhill = make_org("Fernhill Bank")
    dana = make_contact("Dana Reyes", harbor)
    freelancer = make_contact("Jordan Avery")
    deal = make_deal(harbor)
    other_deal = make_deal(fernhill, "Elsewhere")
    log_activity(contact=dana, description="Dana call", occurred_at="2026-12-01T10:00:00Z")
    log_activity(
        deal=deal, description="Deal email", occurred_at="2026-12-02T10:00:00Z", kind="email"
    )
    log_activity(deal=other_deal, description="Other org", occurred_at="2026-12-03T10:00:00Z")
    log_activity(contact=freelancer, description="Freelancer", occurred_at="2026-12-03T10:00:00Z")
    assert descriptions(client, f"/api/organizations/{harbor['id']}/timeline") == [
        "Deal email",
        "Dana call",
    ]


def test_newest_first_with_the_later_entry_first_when_times_match(
    client, make_contact, log_activity
):
    dana = make_contact()
    log_activity(dana, description="Older", occurred_at="2026-11-30T10:00:00Z")
    log_activity(dana, description="Same time, first", occurred_at="2026-12-01T10:00:00Z")
    log_activity(dana, description="Same time, second", occurred_at="2026-12-01T10:00:00Z")
    log_activity(dana, description="Newest", occurred_at="2026-12-02T09:00:00Z")
    assert descriptions(client, f"/api/contacts/{dana['id']}/timeline") == [
        "Newest",
        "Same time, second",
        "Same time, first",
        "Older",
    ]


def test_each_entry_names_its_contact_or_deal(
    client, make_org, make_contact, make_deal, log_activity
):
    org = make_org()
    dana = make_contact("Dana Reyes", org)
    deal = make_deal(org, "Website rebuild", main_contact=dana)
    log_activity(contact=dana, occurred_at="2026-12-01T10:00:00Z")
    log_activity(deal=deal, occurred_at="2026-12-02T10:00:00Z")
    entries = ok(client.get(f"/api/organizations/{org['id']}/timeline"))
    assert (
        entries[0]["deal"] == {"id": deal["id"], "name": "Website rebuild"}
        and entries[0]["contact"] is None
    )
    assert (
        entries[1]["contact"] == {"id": dana["id"], "name": "Dana Reyes"}
        and entries[1]["deal"] is None
    )
