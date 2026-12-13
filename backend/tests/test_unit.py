from collections import Counter
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from typing import Any

import pytest
from pydantic import ValidationError

from app.schemas import FinishInput, SettingsInput
from app.services.adaptive import (
    CONTRAST_MAX,
    CONTRAST_MIN,
    clamp_contrast,
    next_fellow_contrast,
    recommend,
)
from app.services.analytics import (
    aggregate_heatmap,
    build_analytics,
    insights,
    streak_days,
)

BASE = {"hits": 0, "attempts": 0, "duration_seconds": 1, "reaction_ms": 0, "status": "completed"}


@dataclass
class Row:
    hits: int
    attempts: int
    game: str = "star-catcher"
    status: str = "completed"
    difficulty: int = 1
    score: int = 0
    duration_seconds: int = 60
    reaction_ms: float = 500
    created_at: datetime = field(default_factory=lambda: datetime(2026, 12, 13, 10, tzinfo=UTC))
    id: str = "row"
    fellow_contrast: float | None = 0.3
    heatmap: dict[str, Any] | None = None
    engagement: dict[str, Any] | None = None
    metrics: dict[str, Any] | None = None


def test_pace_adaptation_is_bounded_and_requires_evidence():
    assert recommend([])["level"] == 1
    assert recommend([(9, 10, 2)])["level"] == 2
    assert recommend([(9, 10, 2)] * 3)["level"] == 3
    assert recommend([(10, 10, 5)] * 5)["level"] == 5
    assert recommend([(0, 10, 1)])["level"] == 1
    assert recommend([(1, 10, 4)])["level"] == 3


def test_contrast_rises_with_good_performance_and_is_capped():
    step = next_fellow_contrast(0.3, hits=17, attempts=20)
    assert (step.previous, step.current, step.changed) == (0.3, 0.4, True)
    assert "85%" in step.reason
    assert next_fellow_contrast(0.95, 20, 20).current == CONTRAST_MAX
    assert next_fellow_contrast(CONTRAST_MAX, 20, 20).changed is False


def test_contrast_falls_gently_with_poor_performance_and_is_floored():
    assert next_fellow_contrast(0.4, hits=4, attempts=20).current == 0.35
    assert next_fellow_contrast(0.12, 0, 20).current == CONTRAST_MIN
    assert next_fellow_contrast(CONTRAST_MIN, 0, 20).changed is False


def test_contrast_holds_in_the_middle_band_and_without_evidence():
    assert next_fellow_contrast(0.5, 13, 20).changed is False
    step = next_fellow_contrast(0.5, 3, 3)
    assert step.changed is False and "fewer than" in step.reason


def test_contrast_values_are_clamped_and_rounded():
    assert clamp_contrast(0.333333) == 0.33
    assert clamp_contrast(-1) == CONTRAST_MIN
    assert clamp_contrast(5) == CONTRAST_MAX


@pytest.mark.parametrize(
    "changes",
    [
        {"hits": 2, "attempts": 1},
        {"reaction_ms": float("nan")},
        {"duration_seconds": 0},
        {"status": "diagnosed"},
        {"surprise": True},
        {"hits": 1, "attempts": 2, "heatmap": {"hits": [2] + [0] * 11, "misses": [0] * 12}},
        {"attempts": 2, "heatmap": {"hits": [0] * 12, "misses": [0] * 11}},
        {
            "engagement": {
                "face_present_ratio": 1.5,
                "too_close_ratio": 0,
                "auto_pauses": 0,
                "samples": 1,
            }
        },
        {
            "engagement": {
                "face_present_ratio": 1,
                "too_close_ratio": 0,
                "auto_pauses": 0,
                "samples": 1,
                "image": "x",
            }
        },
        {"metrics": {"contrast_threshold": 0}},
    ],
)
def test_invalid_results_rejected(changes):
    with pytest.raises(ValidationError):
        FinishInput(**(BASE | changes))


def test_valid_rich_result_accepted():
    data = FinishInput(
        **BASE
        | {
            "hits": 3,
            "attempts": 5,
            "heatmap": {"hits": [3] + [0] * 11, "misses": [0, 2] + [0] * 10},
            "engagement": {
                "face_present_ratio": 0.9,
                "too_close_ratio": 0.1,
                "median_distance_cm": 55,
                "auto_pauses": 1,
                "samples": 400,
            },
            "metrics": {"contrast_threshold": 0.2},
        }
    )
    assert data.heatmap is not None and sum(data.heatmap.misses) == 2


def test_settings_bounds():
    with pytest.raises(ValidationError):
        SettingsInput(fellow_contrast=0.05)
    with pytest.raises(ValidationError):
        SettingsInput(daily_minutes_limit=90)
    assert SettingsInput(contrast_mode="manual").model_dump(exclude_none=True) == {
        "contrast_mode": "manual"
    }


def test_streak_counts_back_from_today_or_yesterday():
    today = date(2026, 12, 13)
    days = Counter({"2026-12-12": 1, "2026-12-11": 2, "2026-12-09": 1})
    assert streak_days(days, today) == 2
    days["2026-12-13"] = 1
    assert streak_days(days, today) == 3


def test_heatmap_aggregation_and_sides():
    left_heavy = {"hits": [5, 5, 0, 0] * 3, "misses": [0, 0, 5, 5] * 3}
    rows = [Row(30, 60, heatmap=left_heavy), Row(1, 1, heatmap=None)]
    grid = aggregate_heatmap(rows)
    assert grid is not None
    assert grid["sessions"] == 1
    assert grid["left"] == {"events": 30, "accuracy": 100}
    assert grid["right"] == {"events": 30, "accuracy": 0}
    assert grid["cells"][2] == {"hits": 0, "misses": 5, "accuracy": 0}
    assert aggregate_heatmap([Row(1, 1)]) is None


def test_spatial_insight_needs_enough_events_and_is_qualified():
    left_heavy = {"hits": [5, 5, 0, 0] * 3, "misses": [0, 0, 5, 5] * 3}
    notes = insights([Row(30, 60)], aggregate_heatmap([Row(30, 60, heatmap=left_heavy)]))
    spatial = [n for n in notes if n["kind"] == "spatial"]
    assert spatial and "not a vision measurement" in spatial[0]["text"]
    sparse = {"hits": [1, 0, 0, 0] + [0] * 8, "misses": [0, 0, 0, 1] + [0] * 8}
    notes = insights([Row(1, 2)], aggregate_heatmap([Row(1, 2, heatmap=sparse)]))
    assert not [n for n in notes if n["kind"] == "spatial"]


def test_trend_insight_compares_recent_rounds():
    rows = [Row(18, 20)] * 3 + [Row(10, 20)] * 3
    texts = [n["text"] for n in insights(rows, None)]
    assert any("rose from 50% to 90%" in t for t in texts)


def test_build_analytics_summary():
    today = date(2026, 12, 13)
    day = datetime(2026, 12, 13, 9, tzinfo=UTC)
    rows = [
        Row(8, 10, created_at=day, game="glow-finder", metrics={"contrast_threshold": 0.2}),
        Row(0, 0, status="abandoned", created_at=day),
        Row(
            5,
            10,
            created_at=day - timedelta(days=1),
            game="glow-finder",
            metrics={"contrast_threshold": 0.4},
        ),
    ]
    data = build_analytics(rows, today, contrast=0.5, daily_limit=20)
    assert data["sessions"] == 2
    assert data["accuracy"] == 65
    assert data["completion_rate"] == 67
    assert data["streak"] == 2
    assert data["today_minutes"] == 2.0
    assert len(data["daily"]) == 14
    assert data["per_game"]["glow-finder"]["sessions"] == 2
    assert [t["accuracy"] for t in data["trend"]] == [50, 80]
    earned = {a["id"] for a in data["achievements"] if a["earned"]}
    assert {"first-round", "balanced"} <= earned and "ten-rounds" not in earned
    assert any("40% to 20%" in n["text"] for n in data["insights"])
