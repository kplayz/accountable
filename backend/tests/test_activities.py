"""R17, R22, R23: notes, calls and emails, automatic entries, and follow-ups."""

from datetime import UTC, datetime, timedelta

import pytest

from backend.tests.conftest import ok


def test_a_note_call_or_email_can_be_logged_edited_and_deleted(client, make_contact):
    contact = make_contact()
    for kind in ("note", "call", "email"):
        body = {
            "kind": kind,
            "contact_id": contact["id"],
            "description": f"A {kind}",
            "occurred_at": "2026-12-01T17:15:00Z",
        }
        entry = ok(client.post("/api/activities", json=body), 201)
        assert entry["kind"] == kind and entry["occurred_at"] == "2026-12-01T17:15:00Z"
        assert entry["contact"]["name"] == "Dana Reyes" and entry["deal"] is None
        edited = ok(
            client.patch(
                f"/api/activities/{entry['id']}", json={"description": "Changed", "kind": "email"}
            )
        )
        assert edited["description"] == "Changed" and edited["kind"] == "email"
        ok(client.delete(f"/api/activities/{entry['id']}"), 204)
    assert ok(client.get(f"/api/contacts/{contact['id']}/timeline")) == []


def test_when_defaults_to_now_in_utc(log_activity, make_contact):
    before = datetime.now(UTC).replace(microsecond=0)
    entry = log_activity(make_contact())
    when = datetime.strptime(entry["occurred_at"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=UTC)
    assert before - timedelta(seconds=1) <= when <= datetime.now(UTC) + timedelta(seconds=1)


def test_a_time_with_an_offset_is_stored_in_utc(log_activity, make_contact):
    entry = log_activity(make_contact(), occurred_at="2026-12-01T09:15:00-08:00")
    assert entry["occurred_at"] == "2026-12-01T17:15:00Z"


@pytest.fixture
def automatic(client, make_org, make_contact, make_deal) -> list[dict]:
    org = make_org()
    dana = make_contact("Dana Reyes", org)
    deal = make_deal(org, stage="negotiation", main_contact=dana)
    ok(client.post(f"/api/deals/{deal['id']}/move", json={"stage": "won"}))
    entries = ok(client.get(f"/api/contacts/{dana['id']}/timeline"))
    assert {e["kind"] for e in entries} == {"stage_change", "became_customer"}
    return entries


def test_automatic_entries_cannot_be_edited_or_deleted(client, automatic):
    for entry in automatic:
        response = client.patch(f"/api/activities/{entry['id']}", json={"description": "Changed"})
        assert response.status_code == 409
        assert response.json()["detail"] == "Automatic entries can't be edited or deleted."
        assert client.delete(f"/api/activities/{entry['id']}").status_code == 409


def test_automatic_entries_cannot_be_created_through_the_api(client, make_contact):
    contact = make_contact()
    for kind in ("stage_change", "became_customer"):
        body = {"kind": kind, "contact_id": contact["id"], "description": "Sneaky"}
        assert client.post("/api/activities", json=body).status_code == 422


def test_a_follow_up_can_be_marked_done_and_not_done(client, log_activity, make_contact):
    entry = log_activity(make_contact(), follow_up_date="2026-12-07")
    assert entry["follow_up_date"] == "2026-12-07" and entry["follow_up_done"] is False
    done = ok(client.patch(f"/api/activities/{entry['id']}", json={"follow_up_done": True}))
    assert done["follow_up_done"] is True
    undone = ok(client.patch(f"/api/activities/{entry['id']}", json={"follow_up_done": False}))
    assert undone["follow_up_done"] is False


def test_clearing_the_follow_up_date_clears_done(client, log_activity, make_contact):
    entry = log_activity(make_contact(), follow_up_date="2026-12-07", follow_up_done=True)
    assert entry["follow_up_done"] is True
    cleared = ok(client.patch(f"/api/activities/{entry['id']}", json={"follow_up_date": None}))
    assert cleared["follow_up_date"] is None and cleared["follow_up_done"] is False


def test_done_without_a_follow_up_date_is_refused_on_edit(client, log_activity, make_contact):
    entry = log_activity(make_contact())
    response = client.patch(f"/api/activities/{entry['id']}", json={"follow_up_done": True})
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"][-1] == "follow_up_done"


def test_an_activity_on_an_unknown_record_is_refused(client):
    body = {"kind": "note", "contact_id": 999, "description": "Hi"}
    assert client.post("/api/activities", json=body).status_code == 422
    body = {"kind": "note", "deal_id": 999, "description": "Hi"}
    assert client.post("/api/activities", json=body).status_code == 422
