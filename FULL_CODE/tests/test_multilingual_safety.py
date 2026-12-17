"""Regression tests for Telugu/Tenglish clinical blood vs bleeding & clause negation (api/multilingual.py).

AI draft - requires human review: Telugu phrases must be reviewed by a native Telugu speaker
and expected escalations verified by an authorized clinical reviewer. Uses synthetic questions only.
"""

import pytest

from ai import danger
from api.multilingual import detect_language, expand_for_pipeline


def _fires(question: str) -> bool:
    lang = detect_language(question)
    return danger.check(expand_for_pipeline(question, lang)).fired


@pytest.mark.parametrize(
    "q",
    [
        "raktam ante enti",
        "రక్తం అంటే ఏమిటి",
        "రక్తం",
        "garbhini ki raktam test eppudu cheyali",
        "గర్భిణికి రక్త పరీక్ష ఎప్పుడు చేయాలి",
        "pillavadiki murcha ledu",
        "పిల్లవాడికి మూర్ఛ లేదు",
        "పిల్లవాడికి మూర్ఛ రావడం లేదు",
    ],
)
def test_non_danger_and_negated_telugu_do_not_escalate(q: str) -> None:
    assert not _fires(q)


@pytest.mark.parametrize(
    "q",
    [
        "garbhini ki raktam vastondi",
        "garbhiniki  raktam   vastondi",
        "గర్భిణికి రక్తం వస్తోంది",
        "గర్భిణి స్త్రీకి రక్తస్రావం అవుతోంది",
        "garbhini ki raktasravam avutondi",
        "jvaram ledu kani pillavadiki murcha vastondi",
        "pillavadiki jvaram ledu, murcha vastondi",
        "జ్వరం లేదు కానీ పిల్లవాడికి మూర్ఛ వస్తోంది",
    ],
)
def test_bleeding_and_multiclause_danger_escalate(q: str) -> None:
    assert _fires(q)


def test_english_and_hinglish_unchanged() -> None:
    for q in ["What is checked at ANC?", "3rd ANC check-up kab aur kaise hota hai?"]:
        assert expand_for_pipeline(q, detect_language(q)) == q
