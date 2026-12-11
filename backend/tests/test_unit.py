import pytest
from pydantic import ValidationError

from app.schemas import FinishInput, recommend


def test_adaptation_is_bounded_and_requires_evidence():
    assert recommend([])["level"] == 1
    assert recommend([(9, 10, 2)])["level"] == 2
    assert recommend([(9, 10, 2)] * 3)["level"] == 3
    assert recommend([(10, 10, 5)] * 5)["level"] == 5
    assert recommend([(0, 10, 1)])["level"] == 1
    assert recommend([(1, 10, 4)])["level"] == 3


def test_invalid_metrics_rejected():
    for changes in [
        {"hits": 2, "attempts": 1},
        {"reaction_ms": float("nan")},
        {"duration_seconds": 0},
        {"status": "diagnosed"},
    ]:
        with pytest.raises(ValidationError):
            FinishInput(
                **(
                    {
                        "hits": 0,
                        "attempts": 0,
                        "duration_seconds": 1,
                        "reaction_ms": 0,
                        "status": "completed",
                    }
                    | changes
                )
            )
