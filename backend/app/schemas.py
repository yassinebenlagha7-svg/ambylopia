from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Login(Input):
    username: str = Field(min_length=3, max_length=64, pattern=r"^[a-z0-9_-]+$")
    password: str = Field(min_length=8, max_length=128)


class ProfileInput(Input):
    nickname: Literal["Nova Fox", "Luna Owl", "Milo Bear", "Sunny Cat", "Cosmo Panda"]
    avatar: Literal["fox", "owl", "bear", "cat", "panda"] = "fox"


class ConsentInput(Input):
    granted: bool


class StartInput(Input):
    game: Literal["star-catcher", "orbit-breaker", "pattern-pairs"]
    difficulty: int = Field(ge=1, le=5)


class FinishInput(Input):
    hits: int = Field(ge=0, le=1000)
    attempts: int = Field(ge=0, le=1000)
    duration_seconds: int = Field(ge=1, le=300)
    reaction_ms: float = Field(ge=0, le=30000, allow_inf_nan=False)
    status: Literal["completed", "abandoned"]

    @model_validator(mode="after")
    def consistent(self):
        if self.hits > self.attempts:
            raise ValueError("Hits cannot exceed attempts")
        return self


class PlanInput(Input):
    plan: Literal["basic", "premium", "clinic"]
    simulate_success: bool = True


def recommend(results: list[tuple[int, int, int]]) -> dict:
    """Bounded, explainable game difficulty only; no health inference."""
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
