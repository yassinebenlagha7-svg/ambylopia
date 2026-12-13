"""Explainable, bounded adaptation rules. Pure functions: no I/O, fully unit-tested.

Two independent controls are adapted from game performance only:

* **Game pace** (difficulty level 1-5): speed and target size of the game.
* **Fellow-eye contrast** (0.1-1.0): in dichoptic play, elements shown to the
  fellow (stronger) eye are rendered at reduced contrast so that the amblyopic eye
  contributes to the task. As performance holds up, the fellow-eye contrast is raised
  towards binocular balance. This follows the contrast-rebalanced dichoptic design
  described by Hess, Mansouri & Thompson (2010) and Li et al. (2013) and used in
  binocular game trials (Kelly et al. 2016; Holmes et al. 2016), but the start value,
  step sizes and thresholds here are
  engineering defaults, *not* a clinically validated prescription.

Neither rule infers anything about health; they only react to in-game accuracy.
"""

from dataclasses import dataclass

CONTRAST_MIN = 0.1
CONTRAST_MAX = 1.0
CONTRAST_UP_STEP = 0.1
CONTRAST_DOWN_STEP = 0.05
CONTRAST_UP_ACCURACY = 0.80
CONTRAST_DOWN_ACCURACY = 0.50
MIN_ATTEMPTS_FOR_ADAPTATION = 8


def recommend(results: list[tuple[int, int, int]]) -> dict[str, object]:
    """Next game pace from recent completed rounds, newest first: (hits, attempts, level)."""
    if not results:
        return {"level": 1, "reason": "Start with a gentle game pace.", "sample_size": 0}
    recent = results[:5]
    attempts = sum(row[1] for row in recent)
    accuracy = sum(row[0] for row in recent) / attempts if attempts else 0
    previous = recent[0][2]
    change = 1 if len(recent) >= 3 and accuracy >= 0.8 else -1 if accuracy < 0.45 else 0
    level = min(5, max(1, previous + change))
    reason = (
        "Recent game accuracy supports a slightly faster pace."
        if change > 0
        else "Try a gentler pace to keep play comfortable."
        if change < 0
        else "Keep the current pace while gathering more play results."
    )
    return {"level": level, "reason": reason, "sample_size": len(recent)}


@dataclass(frozen=True)
class ContrastStep:
    previous: float
    current: float
    reason: str

    @property
    def changed(self) -> bool:
        return self.current != self.previous


def clamp_contrast(value: float) -> float:
    return round(min(CONTRAST_MAX, max(CONTRAST_MIN, value)), 2)


def next_fellow_contrast(current: float, hits: int, attempts: int) -> ContrastStep:
    """One step of a 1-up/1-down rule on fellow-eye contrast after a completed round.

    Rounds with too few attempts carry too little evidence and leave contrast unchanged.
    """
    current = clamp_contrast(current)
    if attempts < MIN_ATTEMPTS_FOR_ADAPTATION:
        return ContrastStep(
            current,
            current,
            f"Kept at {current:.0%}: fewer than {MIN_ATTEMPTS_FOR_ADAPTATION} attempts this round.",
        )
    accuracy = hits / attempts
    if accuracy >= CONTRAST_UP_ACCURACY and current < CONTRAST_MAX:
        new = clamp_contrast(current + CONTRAST_UP_STEP)
        return ContrastStep(
            current,
            new,
            f"Raised to {new:.0%}: {accuracy:.0%} accuracy met the "
            f"{CONTRAST_UP_ACCURACY:.0%} threshold.",
        )
    if accuracy < CONTRAST_DOWN_ACCURACY and current > CONTRAST_MIN:
        new = clamp_contrast(current - CONTRAST_DOWN_STEP)
        return ContrastStep(
            current,
            new,
            f"Lowered to {new:.0%}: {accuracy:.0%} accuracy was below "
            f"{CONTRAST_DOWN_ACCURACY:.0%}, so the game stays comfortable.",
        )
    return ContrastStep(current, current, f"Kept at {current:.0%}: {accuracy:.0%} accuracy.")
