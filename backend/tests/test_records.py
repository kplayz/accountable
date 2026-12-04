"""Create, read, edit and delete for organizations, contacts and deals."""

import time

from backend.tests.conftest import ok


def test_organizations_can_be_added_read_edited_and_deleted(client, make_org):
    org = make_org(
        "Harbor Health", website="harborhealth.example", industry="Healthcare", notes="Eight sites"
    )
    assert org["name"] == "Harbor Health"
    assert org["website"] == "https://harborhealth.example"
    assert org["contact_count"] == 0 and org["open_deal_count"] == 0

    got = ok(client.get(f"/api/organizations/{org['id']}"))
    assert got["industry"] == "Healthcare" and got["notes"] == "Eight sites"
    assert got["contacts"] == [] and got["deals"] == []

    edited = ok(
        client.patch(f"/api/organizations/{org['id']}", json={"name": "Harbor Health Group"})
    )
    assert edited["name"] == "Harbor Health Group"
    assert edited["industry"] == "Healthcare"

    ok(client.delete(f"/api/organizations/{org['id']}"), 204)
    assert client.get(f"/api/organizations/{org['id']}").status_code == 404


def test_the_organizations_list_counts_contacts_and_open_deals(
    client, make_org, make_contact, make_deal
):
    org = make_org()
    other = make_org("Fernhill Bank")
    make_contact("Dana Reyes", org)
    make_contact("Ann Lee", org)
    make_contact("Free Lancer")
    make_deal(org, "Open one", stage="proposal")
    make_deal(org, "Open two", stage="new")
    make_deal(org, "Won one", stage="won")
    make_deal(org, "Lost one", stage="lost")
    rows = {o["name"]: o for o in ok(client.get("/api/organizations"))}
    assert rows["Harbor Health"]["contact_count"] == 2
    assert rows["Harbor Health"]["open_deal_count"] == 2
    assert rows["Fernhill Bank"]["contact_count"] == 0
    assert other["open_deal_count"] == 0


def test_an_organization_page_lists_its_contacts_and_deals(
    client, make_org, make_contact, make_deal
):
    org = make_org()
    dana = make_contact("Dana Reyes", org)
    make_deal(org, "Website rebuild", main_contact=dana)
    got = ok(client.get(f"/api/organizations/{org['id']}"))
    assert [c["name"] for c in got["contacts"]] == ["Dana Reyes"]
    assert [d["name"] for d in got["deals"]] == ["Website rebuild"]


def test_contacts_can_be_added_read_edited_and_deleted(client, make_org, make_contact):
    org = make_org()
    dana = make_contact(
        "Dana Reyes",
        org,
        email="dana@harbor.example",
        phone="555-0101",
        job_title="Head of Digital",
    )
    assert dana["organization"] == {"id": org["id"], "name": "Harbor Health"}
    assert dana["email"] == "dana@harbor.example"
    assert dana["main_contact_deals"] == []

    edited = ok(
        client.patch(
            f"/api/contacts/{dana['id']}", json={"job_title": "CTO", "status": "qualified"}
        )
    )
    assert edited["job_title"] == "CTO" and edited["status"] == "qualified"
    assert edited["phone"] == "555-0101"

    ok(client.delete(f"/api/contacts/{dana['id']}"), 204)
    assert client.get(f"/api/contacts/{dana['id']}").status_code == 404


def test_a_new_contact_is_a_lead_unless_a_status_is_given(make_contact):
    assert make_contact("Lead Person")["status"] == "lead"
    assert make_contact("Buyer Person", status="customer")["status"] == "customer"


def test_a_contact_can_have_no_organization(make_contact):
    assert make_contact("Jordan Avery")["organization"] is None


def test_contacts_can_be_filtered_by_status(client, make_contact):
    make_contact("A Lead")
    make_contact("A Qualified", status="qualified")
    make_contact("A Customer", status="customer")
    assert [c["name"] for c in ok(client.get("/api/contacts?status=qualified"))] == ["A Qualified"]
    assert len(ok(client.get("/api/contacts"))) == 3
    assert client.get("/api/contacts?status=vip").status_code == 422


def test_deals_can_be_added_read_edited_and_deleted(client, make_org, make_contact, make_deal):
    org = make_org()
    dana = make_contact("Dana Reyes", org)
    deal = make_deal(
        org,
        "Website rebuild",
        stage="proposal",
        value=92_000,
        close_date="2027-01-29",
        main_contact=dana,
    )
    assert deal["organization"] == {"id": org["id"], "name": "Harbor Health"}
    assert deal["main_contact"] == {"id": dana["id"], "name": "Dana Reyes"}
    assert deal["value"] == 92_000 and deal["close_date"] == "2027-01-29"

    listed = ok(client.get("/api/deals"))
    assert listed[0]["organization"]["name"] == "Harbor Health"
    assert listed[0]["main_contact"]["name"] == "Dana Reyes"

    edited = ok(
        client.patch(f"/api/deals/{deal['id']}", json={"value": 95_500, "close_date": "2027-02-05"})
    )
    assert edited["value"] == 95_500 and edited["close_date"] == "2027-02-05"
    assert edited["stage"] == "proposal" and edited["probability"] == 50

    ok(client.delete(f"/api/deals/{deal['id']}"), 204)
    assert client.get(f"/api/deals/{deal['id']}").status_code == 404


def test_unknown_records_get_404(client):
    for path in ["/api/organizations/999", "/api/contacts/999", "/api/deals/999"]:
        assert client.get(path).status_code == 404
        assert client.patch(path, json={"name": "X"}).status_code == 404
        assert client.delete(path).status_code == 404
        assert client.get(f"{path}/delete-impact").status_code == 404
        assert client.get(f"{path}/timeline").status_code == 404
    assert client.post("/api/deals/999/move", json={"stage": "won"}).status_code == 404
    assert client.patch("/api/activities/999", json={"description": "x"}).status_code == 404
    assert client.delete("/api/activities/999").status_code == 404


def test_created_and_updated_times_are_set_and_updated_changes_on_edit(client, engine, make_org):
    from backend.db import organizations

    org = make_org()
    with engine.connect() as conn:
        before = conn.execute(organizations.select().where(organizations.c.id == org["id"])).one()
    assert before.created_at == before.updated_at
    time.sleep(1.1)
    ok(client.patch(f"/api/organizations/{org['id']}", json={"industry": "Healthcare"}))
    with engine.connect() as conn:
        after = conn.execute(organizations.select().where(organizations.c.id == org["id"])).one()
    assert after.created_at == before.created_at
    assert after.updated_at > before.updated_at
