"""R11 and R12: a deal's main contact works at the deal's organization."""

from backend.tests.conftest import ok


def test_changing_a_deals_organization_clears_its_main_contact(
    client, make_org, make_contact, make_deal
):
    harbor = make_org()
    fernhill = make_org("Fernhill Bank")
    dana = make_contact("Dana Reyes", harbor)
    deal = make_deal(harbor, main_contact=dana)
    moved = ok(client.patch(f"/api/deals/{deal['id']}", json={"organization_id": fernhill["id"]}))
    assert moved["organization"]["name"] == "Fernhill Bank"
    assert moved["main_contact"] is None


def test_unless_a_contact_from_the_new_organization_is_given(
    client, make_org, make_contact, make_deal
):
    harbor = make_org()
    fernhill = make_org("Fernhill Bank")
    dana = make_contact("Dana Reyes", harbor)
    priya = make_contact("Priya Natarajan", fernhill)
    deal = make_deal(harbor, main_contact=dana)
    body = {"organization_id": fernhill["id"], "main_contact_id": priya["id"]}
    moved = ok(client.patch(f"/api/deals/{deal['id']}", json=body))
    assert moved["main_contact"]["name"] == "Priya Natarajan"


def test_the_same_organization_keeps_the_main_contact(client, make_org, make_contact, make_deal):
    harbor = make_org()
    dana = make_contact("Dana Reyes", harbor)
    deal = make_deal(harbor, main_contact=dana)
    same = ok(client.patch(f"/api/deals/{deal['id']}", json={"organization_id": harbor["id"]}))
    assert same["main_contact"]["name"] == "Dana Reyes"


def test_a_contact_who_moves_organization_stops_being_main_contact_there(
    client, make_org, make_contact, make_deal
):
    harbor = make_org()
    fernhill = make_org("Fernhill Bank")
    dana = make_contact("Dana Reyes", harbor)
    one = make_deal(harbor, "Website rebuild", main_contact=dana)
    two = make_deal(harbor, "Reporting retainer", main_contact=dana)
    details = ok(client.get(f"/api/contacts/{dana['id']}"))
    assert {d["name"] for d in details["main_contact_deals"]} == {
        "Website rebuild",
        "Reporting retainer",
    }
    assert all(d["organization"]["id"] == harbor["id"] for d in details["main_contact_deals"])

    ok(client.patch(f"/api/contacts/{dana['id']}", json={"organization_id": fernhill["id"]}))
    assert ok(client.get(f"/api/deals/{one['id']}"))["main_contact"] is None
    assert ok(client.get(f"/api/deals/{two['id']}"))["main_contact"] is None
    assert ok(client.get(f"/api/contacts/{dana['id']}"))["main_contact_deals"] == []


def test_leaving_for_no_organization_also_clears_them(client, make_org, make_contact, make_deal):
    harbor = make_org()
    dana = make_contact("Dana Reyes", harbor)
    deal = make_deal(harbor, main_contact=dana)
    ok(client.patch(f"/api/contacts/{dana['id']}", json={"organization_id": None}))
    assert ok(client.get(f"/api/deals/{deal['id']}"))["main_contact"] is None


def test_other_edits_keep_them_as_main_contact(client, make_org, make_contact, make_deal):
    harbor = make_org()
    dana = make_contact("Dana Reyes", harbor)
    deal = make_deal(harbor, main_contact=dana)
    ok(
        client.patch(
            f"/api/contacts/{dana['id']}",
            json={"job_title": "CTO", "organization_id": harbor["id"]},
        )
    )
    assert ok(client.get(f"/api/deals/{deal['id']}"))["main_contact"]["name"] == "Dana Reyes"
