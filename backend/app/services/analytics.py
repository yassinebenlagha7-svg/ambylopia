"""Progress analytics computed from stored game sessions. Pure functions, unit-tested.

Everything here describes *game play*. Spatial heatmaps show where on the screen
targets were caught or missed; they are not a visual-field test, and insights are
phrased accordingly.
"""

from collections import Counter
from collections.abc import Sequence
from datetime import date, datetime, timedelta
from statistics import median
from typing import Any, Protocol

from app.services.adaptive import recommend

HEATMAP_COLS = 4
HEATMAP_ROWS = 3
HEATMAP_CELLS = HEATMAP_COLS * HEATMAP_ROWS
GAMES = ("star-catcher", "orbit-breaker", "pattern-pairs", "glow-finder", "comet-tracker")


class SessionRow(Protocol):
    id: str
    game: str
    difficulty: int
    score: int
    hits: int
    attempts: int
    duration_seconds: int
    status: str
    reaction_ms: float
    created_at: datetime
    fellow_contrast: float | None
    heatmap: dict[str, Any] | None
    engagement: dict[str, Any] | None
    metrics: dict[str, Any] | None


def _pct(numerator: float, denominator: float) -> int:
    return round(numerator / denominator * 100) if denominator else 0


def streak_days(days: Counter[str], today: date) -> int:
    cursor = today if days[today.isoformat()] else today - timedelta(days=1)
    streak = 0
    while days[cursor.isoformat()]:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def aggregate_heatmap(rows: Sequence[SessionRow], limit: int = 20) -> dict[str, Any] | None:
    """Sum per-cell hits/misses over the most recent sessions that carry a heatmap."""
    hits = [0] * HEATMAP_CELLS
    misses = [0] * HEATMAP_CELLS
    used = 0
    for row in rows:
        if used >= limit:
            break
        grid = row.heatmap
        if not grid or len(grid.get("hits", [])) != HEATMAP_CELLS:
            continue
        used += 1
        for i in range(HEATMAP_CELLS):
            hits[i] += int(grid["hits"][i])
            misses[i] += int(grid["misses"][i])
    if not used:
        return None
    cells = [
        {"hits": h, "misses": m, "accuracy": _pct(h, h + m) if h + m else None}
        for h, m in zip(hits, misses, strict=True)
    ]
    half = HEATMAP_COLS // 2

    def side(cols: range) -> dict[str, int | None]:
        h = sum(hits[r * HEATMAP_COLS + c] for r in range(HEATMAP_ROWS) for c in cols)
        m = sum(misses[r * HEATMAP_COLS + c] for r in range(HEATMAP_ROWS) for c in cols)
        return {"events": h + m, "accuracy": _pct(h, h + m) if h + m else None}

    return {
        "cols": HEATMAP_COLS,
        "rows": HEATMAP_ROWS,
        "sessions": used,
        "cells": cells,
        "left": side(range(0, half)),
        "right": side(range(half, HEATMAP_COLS)),
    }


def engagement_summary(rows: Sequence[SessionRow]) -> dict[str, Any] | None:
    samples = [r.engagement for r in rows if r.engagement][:20]
    if not samples:
        return None
    distances = [s["median_distance_cm"] for s in samples if s.get("median_distance_cm")]
    return {
        "sessions": len(samples),
        "face_present": round(median(s["face_present_ratio"] for s in samples) * 100),
        "too_close": round(median(s.get("too_close_ratio", 0) for s in samples) * 100),
        "median_distance_cm": round(median(distances)) if distances else None,
        "auto_pauses": sum(int(s.get("auto_pauses", 0)) for s in samples),
    }


def achievements(done: Sequence[SessionRow], streak: int, contrast: float | None) -> list[dict]:
    games_played = {r.game for r in done}
    total_hits = sum(r.hits for r in done)
    best_accuracy = max((r.hits / r.attempts for r in done if r.attempts >= 10), default=0.0)
    rules = [
        ("first-round", "First discovery", "Complete your first round.", len(done), 1),
        ("ten-rounds", "Regular explorer", "Complete ten rounds.", len(done), 10),
        ("streak-3", "Three-day rhythm", "Play on three days in a row.", streak, 3),
        ("streak-7", "Week of wonder", "Play on seven days in a row.", streak, 7),
        ("all-games", "Grand tour", "Try every game.", len(games_played), len(GAMES)),
        ("hundred-hits", "Hundred sparks", "Collect 100 successful actions.", total_hits, 100),
        (
            "sharp-round",
            "Sharp eyes",
            "Reach 90% accuracy in a round with 10+ attempts.",
            round(best_accuracy * 100),
            90,
        ),
        (
            "balanced",
            "Halfway to balance",
            "Fellow-eye contrast reaches 50%.",
            round((contrast or 0) * 100),
            50,
        ),
    ]
    return [
        {
            "id": key,
            "title": title,
            "description": description,
            "earned": value >= target,
            "progress": min(100, _pct(value, target)),
        }
        for key, title, description, value, target in rules
    ]


def insights(done: Sequence[SessionRow], heatmap: dict[str, Any] | None) -> list[dict[str, str]]:
    """Plain-language observations; each states the evidence it is based on."""
    notes: list[dict[str, str]] = []
    scored = [r for r in done if r.attempts >= 5]
    if len(scored) >= 6:
        recent, earlier = scored[:3], scored[3:6]
        now_acc = _pct(sum(r.hits for r in recent), sum(r.attempts for r in recent))
        then_acc = _pct(sum(r.hits for r in earlier), sum(r.attempts for r in earlier))
        delta = now_acc - then_acc
        if abs(delta) >= 5:
            direction = "rose" if delta > 0 else "fell"
            notes.append(
                {
                    "kind": "trend",
                    "text": f"Accuracy {direction} from {then_acc}% to {now_acc}% "
                    "comparing the last three rounds with the three before.",
                }
            )
        else:
            notes.append(
                {"kind": "trend", "text": f"Accuracy is steady at about {now_acc}% recently."}
            )
    if heatmap:
        left, right = heatmap["left"], heatmap["right"]
        if (
            left["accuracy"] is not None
            and right["accuracy"] is not None
            and min(left["events"], right["events"]) >= 30
            and abs(left["accuracy"] - right["accuracy"]) >= 15
        ):
            better = "left" if left["accuracy"] > right["accuracy"] else "right"
            notes.append(
                {
                    "kind": "spatial",
                    "text": f"Targets on the {better} side of the screen were caught more often "
                    f"({left['accuracy']}% left vs {right['accuracy']}% right). This describes "
                    "game play only and is not a vision measurement.",
                }
            )
    thresholds = [
        (r.created_at, r.metrics["contrast_threshold"])
        for r in done
        if r.game == "glow-finder" and r.metrics and r.metrics.get("contrast_threshold")
    ]
    if len(thresholds) >= 2:
        latest, first = thresholds[0][1], thresholds[-1][1]
        notes.append(
            {
                "kind": "contrast",
                "text": f"In Glow Finder, the faintest glow found went from {first:.0%} to "
                f"{latest:.0%} contrast over {len(thresholds)} rounds (lower is finer).",
            }
        )
    if not notes:
        notes.append(
            {"kind": "info", "text": "Play a few more rounds to unlock personal insights."}
        )
    return notes


def build_analytics(
    rows: Sequence[SessionRow],
    today: date,
    contrast: float | None = None,
    contrast_history: Sequence[dict[str, Any]] = (),
    daily_limit: int | None = None,
) -> dict[str, Any]:
    """Analytics payload for one profile. ``rows`` must be ordered newest first."""
    done = [r for r in rows if r.status == "completed"]
    attempts = sum(r.attempts for r in done)
    daily = Counter(r.created_at.date().isoformat() for r in done)
    streak = streak_days(daily, today)
    today_seconds = sum(r.duration_seconds for r in rows if r.created_at.date() == today)
    per_game = {}
    for game in GAMES:
        played = [r for r in done if r.game == game]
        if played:
            per_game[game] = {
                "sessions": len(played),
                "accuracy": _pct(sum(r.hits for r in played), sum(r.attempts for r in played)),
                "best_score": max(r.score for r in played),
            }
    heatmap = aggregate_heatmap(done)
    return {
        "sessions": len(done),
        "minutes": round(sum(r.duration_seconds for r in rows) / 60, 1),
        "accuracy": _pct(sum(r.hits for r in done), attempts),
        "streak": streak,
        "completion_rate": _pct(len(done), len(rows)),
        "today_minutes": round(today_seconds / 60, 1),
        "daily_limit": daily_limit,
        "recommendation": recommend([(r.hits, r.attempts, r.difficulty) for r in done]),
        "fellow_contrast": contrast,
        "daily": [
            {
                "date": (today - timedelta(days=i)).isoformat(),
                "sessions": daily[(today - timedelta(days=i)).isoformat()],
            }
            for i in reversed(range(14))
        ],
        "trend": [
            {
                "date": r.created_at.isoformat(),
                "game": r.game,
                "accuracy": _pct(r.hits, r.attempts) if r.attempts else None,
                "fellow_contrast": r.fellow_contrast,
            }
            for r in reversed(done[:30])
        ],
        "per_game": per_game,
        "heatmap": heatmap,
        "engagement": engagement_summary(done),
        "contrast_history": list(contrast_history),
        "achievements": achievements(done, streak, contrast),
        "insights": insights(done, heatmap),
        "history": [
            {
                "id": r.id,
                "game": r.game,
                "score": r.score,
                "difficulty": r.difficulty,
                "status": r.status,
                "duration_seconds": r.duration_seconds,
                "accuracy": _pct(r.hits, r.attempts) if r.attempts else None,
                "fellow_contrast": r.fellow_contrast,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows[:30]
        ],
        "window": "Latest 500 sessions",
    }
