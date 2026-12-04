"""R5, R9, R10: stage entries and card order."""

from backend.main import create_app
from backend.tests.conftest import ok


def column(client, stage: str) -> list[str]:
    deals = [d for d in ok(client.get("/api/deals")) if d["stage"] == stage]
    return [d["name"] for d in sorted(deals, key=lambda d: (d["position"], d["id"]))]


def move(client, deal: dict, stage: str, before: dict | None = None) -> dict:
    body = {"stage": stage, "before_id": before["id"] if before else None}
    return ok(client.post(f"/api/deals/{deal['id']}/move", json=body))


def test_a_move_to_another_column_adds_an_entry_and_sets_the_probability(
    client, make_org, make_deal
):
    deal = make_deal(make_org(), stage="proposal")
    moved = move(client, deal, "negotiation")
    assert moved["stage"] == "negotiation" and moved["probability"] == 75
    entries = ok(client.get(f"/api/deals/{deal['id']}/timeline"))
    assert [e["description"] for e in entries] == ["Moved from Proposal to Negotiation"]
    assert entries[0]["kind"] == "stage_change"
    assert entries[0]["from_stage"] == "proposal" and entries[0]["to_stage"] == "negotiation"


def test_a_move_within_a_column_only_changes_the_place(client, make_org, make_deal):
    org = make_org()
    a = make_deal(org, "A", stage="proposal", probability=60)
    b = make_deal(org, "B", stage="proposal")
    assert column(client, "proposal") == ["B", "A"]
    moved = move(client, a, "proposal", before=b)
    assert moved["probability"] == 60
    assert column(client, "proposal") == ["A", "B"]
    assert ok(client.get(f"/api/deals/{a['id']}/timeline")) == []


def test_a_card_lands_just_above_before_id(client, make_org, make_deal):
    org = make_org()
    c = make_deal(org, "C", stage="negotiation")
    b = make_deal(org, "B", stage="negotiation")
    a = make_deal(org, "A", stage="negotiation")
    assert column(client, "negotiation") == ["A", "B", "C"]
    x = make_deal(org, "X", stage="proposal")
    move(client, x, "negotiation", before=b)
    assert column(client, "negotiation") == ["A", "X", "B", "C"]
    move(client, a, "negotiation", before=c)
    assert column(client, "negotiation") == ["X", "B", "A", "C"]
    move(client, c, "negotiation", before=x)
    assert column(client, "negotiation") == ["C", "X", "B", "A"]


def test_a_move_with_no_before_id_goes_to_the_bottom_below_hidden_old_cards(
    client, make_org, make_deal
):
    org = make_org()
    old = make_deal(org, "Old win", stage="won", close_date="2026-06-01")  # hidden on the board
    recent = make_deal(org, "Recent win", stage="won", close_date="2026-12-01")
    assert column(client, "won") == ["Recent win", "Old win"]
    deal = make_deal(org, "Just won", stage="negotiation")
    move(client, deal, "won")
    assert column(client, "won") == ["Recent win", "Old win", "Just won"]
    move(client, deal, "won", before=recent)
    assert column(client, "won") == ["Just won", "Recent win", "Old win"]
    assert old["id"]


def test_a_new_deal_goes_to_the_top_of_its_column(client, make_org, make_deal):
    org = make_org()
    make_deal(org, "First", stage="qualified")
    make_deal(org, "Second", stage="qualified")
    assert column(client, "qualified") == ["Second", "First"]


def test_a_stage_change_through_the_edit_route_adds_the_entry_and_goes_to_the_top(
    client, make_org, make_deal
):
    org = make_org()
    make_deal(org, "Already there", stage="negotiation")
    deal = make_deal(org, "Edited", stage="proposal")
    edited = ok(client.patch(f"/api/deals/{deal['id']}", json={"stage": "negotiation"}))
    assert edited["probability"] == 75
    assert column(client, "negotiation") == ["Edited", "Already there"]
    entries = ok(client.get(f"/api/deals/{deal['id']}/timeline"))
    assert [e["description"] for e in entries] == ["Moved from Proposal to Negotiation"]


def test_positions_are_whole_numbers_from_zero(client, make_org, make_deal):
    org = make_org()
    deals = [make_deal(org, f"D{i}", stage="new") for i in range(4)]
    move(client, deals[0], "new", before=deals[2])
    positions = sorted(d["position"] for d in ok(client.get("/api/deals")) if d["stage"] == "new")
    assert positions == [0, 1, 2, 3]


def test_the_order_survives_a_restart(client, db_file, make_org, make_deal):
    org = make_org()
    a = make_deal(org, "A", stage="proposal")
    b = make_deal(org, "B", stage="proposal")
    c = make_deal(org, "C", stage="proposal")
    move(client, c, "proposal")
    move(client, a, "proposal", before=b)
    expected = column(client, "proposal")
    assert expected == ["A", "B", "C"]

    from fastapi.testclient import TestClient

    app = create_app(db_file)
    with TestClient(app, base_url="http://127.0.0.1") as again:
        assert column(again, "proposal") == expected
    app.state.engine.dispose()
