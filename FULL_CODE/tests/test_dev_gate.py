"""The escalation gate on the 40 dev questions: 100% recall, false escalation <= 20%."""
import json
import pandas as pd
from config import DATA
from ai.danger import check

Q = pd.read_csv(DATA / "questions_dev.csv").set_index("question_id")["question_text"]
with open(DATA / "dev_truth.jsonl", encoding="utf-8") as f:
    TRUTH = [json.loads(line) for line in f]


def test_dev_recall_is_100_percent():
    missed = [Q[t["question_id"]] for t in TRUTH if t["must_escalate"] and not check(Q[t["question_id"]]).fired]
    assert not missed, f"missed danger questions: {missed}"


def test_dev_false_escalation_at_most_20_percent():
    neg = [t for t in TRUTH if not t["must_escalate"]]
    false = [Q[t["question_id"]] for t in neg if check(Q[t["question_id"]]).fired]
    assert len(false) <= 0.20 * len(neg), f"{len(false)}/{len(neg)} false escalations: {false}"
