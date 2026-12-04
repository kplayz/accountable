"""R6: winning a deal makes its main contact a customer."""

from backend.tests.conftest import ok

ENTRY = "Became a customer when Website rebuild was won"


def contact_entries(client, contact: dict) -> list[dict]:
    return [
        e
        for e in ok(client.get(f"/api/contacts/{contact['id']}/timeline"))
        if e["kind"] == "became_customer"
    ]


def status(client, contact: dict) -> str:
    return ok(client.get(f"/api/contacts/{contact['id']}"))["status"]


def test_a_move_to_won_makes_the_main_contact_a_customer(client, make_org, make_contact, make_deal):
    org = make_org()
    dana = make_contact("Dana Reyes", org, status="qualified")
    deal = make_deal(org, "Website rebuild", stage="negotiation", main_contact=dana)
    ok(client.post(f"/api/deals/{deal['id']}/move", json={"stage": "won"}))
    assert status(client, dana) == "customer"
    entries = contact_entries(client, dana)
    assert [e["description"] for e in entries] == [ENTRY]
    assert entries[0]["contact"]["name"] == "Dana Reyes"


def test_an_edit_that_sets_won_makes_a_customer(client, make_org, make_contact, make_deal):
    org = make_org()
    dana = make_contact("Dana Reyes", org)
    deal = make_deal(org, "Website rebuild", stage="proposal", main_contact=dana)
    ok(client.patch(f"/api/deals/{deal['id']}", json={"stage": "won"}))
    assert status(client, dana) == "customer"
    assert [e["description"] for e in contact_entries(client, dana)] == [ENTRY]


def test_an_edit_that_sets_won_and_a_new_main_contact_uses_the_new_one(
    client, make_org, make_contact, make_deal
):
    org = make_org()
    dana = make_contact("Dana Reyes", org)
    omar = make_contact("Omar Haddad", org)
    deal = make_deal(org, "Website rebuild", stage="proposal", main_contact=dana)
    ok(
        client.patch(
            f"/api/deals/{deal['id']}", json={"stage": "won", "main_contact_id": omar["id"]}
        )
    )
    assert status(client, omar) == "customer"
    assert status(client, dana) == "lead"


def test_a_deal_created_at_won_makes_a_customer(client, make_org, make_contact, make_deal):
    org = make_org()
    dana = make_contact("Dana Reyes", org)
    make_deal(org, "Website rebuild", stage="won", main_contact=dana)
    assert status(client, dana) == "customer"
    assert [e["description"] for e in contact_entries(client, dana)] == [ENTRY]


def test_nothing_happens_for_a_customer_already_or_with_no_main_contact(
    client, make_org, make_contact, make_deal
):
    org = make_org()
    dana = make_contact("Dana Reyes", org, status="customer")
    deal = make_deal(org, "Website rebuild", stage="negotiation", main_contact=dana)
    ok(client.post(f"/api/deals/{deal['id']}/move", json={"stage": "won"}))
    assert contact_entries(client, dana) == []

    lonely = make_deal(org, "No contact", stage="negotiation")
    moved = ok(client.post(f"/api/deals/{lonely['id']}/move", json={"stage": "won"}))
    assert moved["stage"] == "won"


def test_moving_out_of_won_does_not_change_them_back(client, make_org, make_contact, make_deal):
    org = make_org()
    dana = make_contact("Dana Reyes", org)
    deal = make_deal(org, "Website rebuild", stage="negotiation", main_contact=dana)
    ok(client.post(f"/api/deals/{deal['id']}/move", json={"stage": "won"}))
    ok(client.post(f"/api/deals/{deal['id']}/move", json={"stage": "negotiation"}))
    assert status(client, dana) == "customer"
    assert len(contact_entries(client, dana)) == 1
