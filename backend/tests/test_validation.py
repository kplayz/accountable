"""Invalid input gets a 422 with a message on the field."""

import pytest

from backend.tests.conftest import ok


def field_errors(response) -> dict[str, str]:
    assert response.status_code == 422, response.text
    return {e["loc"][-1]: e["msg"] for e in response.json()["detail"]}


@pytest.mark.parametrize(
    ("body", "field", "message"),
    [
        ({}, "name", "Enter a name."),
        ({"name": ""}, "name", "Enter a name."),
        ({"name": "   "}, "name", "Enter a name."),
        ({"name": "x" * 201}, "name", "Use 200 characters or fewer."),
    ],
)
def test_an_organization_needs_a_name_of_up_to_200_characters(client, body, field, message):
    assert field_errors(client.post("/api/organizations", json=body))[field] == message


def test_names_are_trimmed_and_200_characters_is_fine(client):
    org = ok(client.post("/api/organizations", json={"name": "  Harbor Health  "}), 201)
    assert org["name"] == "Harbor Health"
    ok(client.post("/api/organizations", json={"name": "x" * 200}), 201)


def test_an_edit_cannot_clear_a_name(client, make_org):
    org = make_org()
    assert field_errors(client.patch(f"/api/organizations/{org['id']}", json={"name": None}))[
        "name"
    ]


def test_a_website_gets_https_when_it_has_no_scheme(make_org):
    assert make_org(website="harbor.example")["website"] == "https://harbor.example"
    assert make_org("B", website="http://old.example")["website"] == "http://old.example"
    assert make_org("C", website="  ")["website"] is None


@pytest.mark.parametrize(
    "email", ["dana", "dana@", "dana@harbor", "@harbor.example", "da na@harbor.example"]
)
def test_a_bad_email_gets_a_message(client, email):
    errors = field_errors(client.post("/api/contacts", json={"name": "Dana", "email": email}))
    assert errors["email"] == "Enter an email address like dana@example.com."


def test_a_good_email_or_none_is_fine(make_contact):
    assert make_contact(email="dana@harbor.example")["email"] == "dana@harbor.example"
    assert make_contact("B", email="")["email"] is None


def test_unknown_stage_status_or_kind(client, make_org, make_contact):
    org = make_org()
    contact = make_contact(organization=org)
    assert "status" in field_errors(
        client.post("/api/contacts", json={"name": "X", "status": "vip"})
    )
    body = {
        "name": "D",
        "organization_id": org["id"],
        "stage": "maybe",
        "value": 1,
        "close_date": "2027-01-01",
    }
    assert field_errors(client.post("/api/deals", json=body))["stage"] == "Choose a stage."
    activity = {"kind": "meeting", "contact_id": contact["id"], "description": "Hi"}
    assert (
        field_errors(client.post("/api/activities", json=activity))["kind"]
        == "Choose note, call or email."
    )


def deal_body(org: dict, **fields) -> dict:
    return {
        "name": "Website rebuild",
        "organization_id": org["id"],
        "stage": "new",
        "value": 1000,
        "close_date": "2027-01-01",
        **fields,
    }


@pytest.mark.parametrize(
    ("fields", "field"),
    [
        ({"value": -1}, "value"),
        ({"value": 100_000_001}, "value"),
        ({"value": 10.5}, "value"),
        ({"probability": -1}, "probability"),
        ({"probability": 101}, "probability"),
        ({"close_date": None}, "close_date"),
        ({"close_date": "not a date"}, "close_date"),
        ({"organization_id": None}, "organization_id"),
        ({"organization_id": 999}, "organization_id"),
    ],
)
def test_deal_fields_are_checked(client, make_org, fields, field):
    org = make_org()
    assert field in field_errors(client.post("/api/deals", json=deal_body(org, **fields)))


def test_a_deal_needs_an_organization_and_a_close_date(client):
    body = {"name": "D", "stage": "new", "value": 1}
    errors = field_errors(client.post("/api/deals", json=body))
    assert errors["organization_id"] == "Choose an organization."
    assert errors["close_date"] == "Enter a close date."


def test_value_and_probability_limits_are_accepted(make_org, make_deal):
    org = make_org()
    assert make_deal(org, value=0)["value"] == 0
    assert make_deal(org, value=100_000_000, probability=100)["probability"] == 100


def test_a_main_contact_from_another_organization_is_refused(
    client, make_org, make_contact, make_deal
):
    harbor = make_org()
    fernhill = make_org("Fernhill Bank")
    priya = make_contact("Priya Natarajan", fernhill)
    errors = field_errors(
        client.post("/api/deals", json=deal_body(harbor, main_contact_id=priya["id"]))
    )
    assert errors["main_contact_id"] == "Choose a contact who works at this organization."
    deal = make_deal(harbor)
    errors = field_errors(
        client.patch(f"/api/deals/{deal['id']}", json={"main_contact_id": priya["id"]})
    )
    assert "main_contact_id" in errors


def test_done_needs_a_follow_up_date(client, make_contact):
    contact = make_contact()
    body = {
        "kind": "call",
        "contact_id": contact["id"],
        "description": "Hi",
        "follow_up_done": True,
    }
    errors = field_errors(client.post("/api/activities", json=body))
    assert errors["follow_up_done"] == "Set a follow-up date before marking it done."


def test_an_activity_is_on_exactly_one_contact_or_deal(client, make_org, make_contact, make_deal):
    org = make_org()
    contact = make_contact(organization=org)
    deal = make_deal(org)
    both = {"kind": "note", "description": "Hi", "contact_id": contact["id"], "deal_id": deal["id"]}
    neither = {"kind": "note", "description": "Hi"}
    for body in (both, neither):
        assert "contact_id" in field_errors(client.post("/api/activities", json=body))


def test_an_activity_needs_a_description(client, make_contact):
    contact = make_contact()
    body = {"kind": "note", "contact_id": contact["id"], "description": "  "}
    assert (
        field_errors(client.post("/api/activities", json=body))["description"]
        == "Enter a description."
    )


def test_a_before_id_from_another_column_is_refused(client, make_org, make_deal):
    org = make_org()
    moving = make_deal(org, "Moving", stage="new")
    elsewhere = make_deal(org, "Elsewhere", stage="proposal")
    response = client.post(
        f"/api/deals/{moving['id']}/move", json={"stage": "qualified", "before_id": elsewhere["id"]}
    )
    assert "before_id" in field_errors(response)
    assert ok(client.get(f"/api/deals/{moving['id']}"))["stage"] == "new"
    assert ok(client.get(f"/api/deals/{moving['id']}/timeline")) == []
