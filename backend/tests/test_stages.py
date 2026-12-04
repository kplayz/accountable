"""R1 to R4: stages, usual probabilities and furthest_stage."""

import pytest

from backend import rules
from backend.tests.conftest import ok


def test_the_six_stages_in_order_with_the_first_four_open():
    assert rules.STAGES == ("new", "qualified", "proposal", "negotiation", "won", "lost")
    assert rules.OPEN_STAGES == ("new", "qualified", "proposal", "negotiation")


def test_the_usual_probabilities():
    assert rules.USUAL_PROBABILITY == {
        "new": 10,
        "qualified": 25,
        "proposal": 50,
        "negotiation": 75,
        "won": 100,
        "lost": 0,
    }


@pytest.mark.parametrize("stage", list(rules.USUAL_PROBABILITY))
def test_a_new_deal_gets_its_stage_probability(make_org, make_deal, stage):
    assert make_deal(make_org(), stage=stage)["probability"] == rules.USUAL_PROBABILITY[stage]


def test_a_new_deal_keeps_a_probability_set_by_hand(make_org, make_deal):
    assert make_deal(make_org(), stage="proposal", probability=65)["probability"] == 65


def test_a_stage_change_resets_the_probability(client, make_org, make_deal):
    deal = make_deal(make_org(), stage="proposal", probability=65)
    moved = ok(client.patch(f"/api/deals/{deal['id']}", json={"stage": "negotiation"}))
    assert moved["probability"] == 75
    moved = ok(client.post(f"/api/deals/{deal['id']}/move", json={"stage": "qualified"}))
    assert moved["probability"] == 25


def test_a_stage_change_with_a_probability_keeps_it(client, make_org, make_deal):
    deal = make_deal(make_org(), stage="proposal")
    moved = ok(
        client.patch(f"/api/deals/{deal['id']}", json={"stage": "negotiation", "probability": 80})
    )
    assert moved["stage"] == "negotiation" and moved["probability"] == 80


def test_editing_other_fields_keeps_a_probability_set_by_hand(client, make_org, make_deal):
    deal = make_deal(make_org(), stage="proposal", probability=65)
    edited = ok(client.patch(f"/api/deals/{deal['id']}", json={"name": "Renamed", "value": 1234}))
    assert edited["probability"] == 65
    edited = ok(
        client.patch(f"/api/deals/{deal['id']}", json={"stage": "proposal", "probability": 55})
    )
    assert edited["probability"] == 55


def test_furthest_stage_only_moves_forward(client, make_org, make_deal):
    deal = make_deal(make_org(), stage="new")
    assert deal["furthest_stage"] == "new"
    for stage, furthest in [
        ("proposal", "proposal"),
        ("qualified", "proposal"),
        ("lost", "proposal"),
        ("negotiation", "negotiation"),
        ("won", "won"),
        ("new", "won"),
    ]:
        deal = ok(client.post(f"/api/deals/{deal['id']}/move", json={"stage": stage}))
        assert deal["furthest_stage"] == furthest, stage


def test_a_deal_created_at_lost_has_new_as_its_furthest_stage(make_org, make_deal):
    assert make_deal(make_org(), stage="lost")["furthest_stage"] == "new"
    assert make_deal(make_org(), stage="negotiation")["furthest_stage"] == "negotiation"


def test_advance_furthest():
    assert rules.advance_furthest("new", "proposal") == "proposal"
    assert rules.advance_furthest("proposal", "qualified") == "proposal"
    assert rules.advance_furthest("negotiation", "lost") == "negotiation"
    assert rules.advance_furthest("won", "negotiation") == "won"
