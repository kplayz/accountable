"""R13 to R16: delete impact counts match what the delete does, through the database's cascades."""

from sqlalchemy import func, select

from backend.db import activities
from backend.tests.conftest import ok


def test_foreign_keys_are_on_for_request_connections(client, engine):
    with engine.connect() as conn:
        assert conn.exec_driver_sql("PRAGMA foreign_keys").scalar() == 1


def setup_harbor(make_org, make_contact, make_deal, log_activity, client):
    harbor = make_org()
    dana = make_contact("Dana Reyes", harbor)
    omar = make_contact("Omar Haddad", harbor)
    one = make_deal(harbor, "Website rebuild", stage="proposal", main_contact=dana)
    two = make_deal(harbor, "Reporting retainer", stage="negotiation", main_contact=dana)
    log_activity(deal=one)
    log_activity(deal=one)
    log_activity(deal=two)
    ok(
        client.post(f"/api/deals/{two['id']}/move", json={"stage": "won"})
    )  # stage entry and customer entry
    log_activity(contact=dana)
    log_activity(contact=omar)
    return harbor, dana, omar, one, two


def count_activities(engine) -> int:
    with engine.connect() as conn:
        return conn.execute(select(func.count()).select_from(activities)).scalar_one()


def test_deleting_an_organization_deletes_its_deals_and_their_activities(
    client, engine, make_org, make_contact, make_deal, log_activity
):
    harbor, dana, omar, _, _ = setup_harbor(make_org, make_contact, make_deal, log_activity, client)
    impact = ok(client.get(f"/api/organizations/{harbor['id']}/delete-impact"))
    assert impact == {"deals": 2, "activities": 4, "contacts_kept": 2}
    before = count_activities(engine)

    ok(client.delete(f"/api/organizations/{harbor['id']}"), 204)
    assert count_activities(engine) == before - impact["activities"]
    assert ok(client.get("/api/deals")) == []
    kept = ok(client.get(f"/api/contacts/{dana['id']}"))
    assert kept["organization"] is None
    # Their own activities stay: Dana's call and her "became a customer" entry.
    assert len(ok(client.get(f"/api/contacts/{dana['id']}/timeline"))) == 2
    assert len(ok(client.get(f"/api/contacts/{omar['id']}/timeline"))) == 1


def test_deleting_a_contact_deletes_their_activities_and_keeps_their_deals(
    client, engine, make_org, make_contact, make_deal, log_activity
):
    _, dana, _, one, two = setup_harbor(make_org, make_contact, make_deal, log_activity, client)
    impact = ok(client.get(f"/api/contacts/{dana['id']}/delete-impact"))
    assert impact == {"activities": 2, "deals_kept": 2}  # her call and the automatic entry
    before = count_activities(engine)

    ok(client.delete(f"/api/contacts/{dana['id']}"), 204)
    assert count_activities(engine) == before - impact["activities"]
    for deal in (one, two):
        assert ok(client.get(f"/api/deals/{deal['id']}"))["main_contact"] is None
    assert len(ok(client.get(f"/api/deals/{one['id']}/timeline"))) == 2


def test_deleting_a_deal_deletes_its_activities(
    client, engine, make_org, make_contact, make_deal, log_activity
):
    *_, two = setup_harbor(make_org, make_contact, make_deal, log_activity, client)
    impact = ok(client.get(f"/api/deals/{two['id']}/delete-impact"))
    assert impact == {"activities": 2}  # the call and the stage entry
    before = count_activities(engine)
    ok(client.delete(f"/api/deals/{two['id']}"), 204)
    assert count_activities(engine) == before - 2
    assert [d["name"] for d in ok(client.get("/api/deals"))] == ["Website rebuild"]


def test_counts_are_zero_for_a_bare_record(client, make_org, make_contact, make_deal):
    org = make_org()
    contact = make_contact("Bare", org)
    deal = make_deal(org)
    assert ok(client.get(f"/api/organizations/{org['id']}/delete-impact")) == {
        "deals": 1,
        "activities": 0,
        "contacts_kept": 1,
    }
    assert ok(client.get(f"/api/contacts/{contact['id']}/delete-impact")) == {
        "activities": 0,
        "deals_kept": 0,
    }
    assert ok(client.get(f"/api/deals/{deal['id']}/delete-impact")) == {"activities": 0}
