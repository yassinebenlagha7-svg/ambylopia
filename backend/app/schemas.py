"""Request schemas. Every field the browser can send is bounded and extra fields are rejected."""

from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.services.analytics import HEATMAP_CELLS

GameId = Literal["star-catcher", "orbit-breaker", "pattern-pairs", "glow-finder", "comet-tracker"]
Ratio = Field(ge=0, le=1, allow_inf_nan=False)


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Login(Input):
    username: str = Field(min_length=3, max_length=64, pattern=r"^[a-z0-9_-]+$")
    password: str = Field(min_length=8, max_length=128)


class Register(Input):
    username: str = Field(min_length=3, max_length=64, pattern=r"^[a-z0-9_-]+$")
    password: str = Field(min_length=10, max_length=128)
    # The exact privacy-notice version shown to the parent; must match the server's.
    privacy_version: str = Field(min_length=1, max_length=32)
    accept_privacy: Literal[True]

    @model_validator(mode="after")
    def password_differs_from_username(self) -> Self:
        if self.username in self.password.lower():
            raise ValueError("Password must not contain the username")
        return self


class DeleteAccount(Input):
    password: str = Field(min_length=8, max_length=128)


class ProfileInput(Input):
    # Fixed synthetic nicknames: the demonstrator must never hold a real child's name.
    nickname: Literal["Nova Fox", "Luna Owl", "Milo Bear", "Sunny Cat", "Cosmo Panda"]
    avatar: Literal["fox", "owl", "bear", "cat", "panda"] = "fox"


class ConsentInput(Input):
    granted: bool


class StartInput(Input):
    game: GameId
    difficulty: int = Field(ge=1, le=5)


class Heatmap(Input):
    """Hits and misses per screen cell (4 columns x 3 rows, row-major)."""

    hits: list[int] = Field(min_length=HEATMAP_CELLS, max_length=HEATMAP_CELLS)
    misses: list[int] = Field(min_length=HEATMAP_CELLS, max_length=HEATMAP_CELLS)

    @model_validator(mode="after")
    def bounded(self) -> Self:
        if any(v < 0 or v > 1000 for v in self.hits + self.misses):
            raise ValueError("Heatmap counts must be between 0 and 1000")
        return self


class Engagement(Input):
    """Aggregates computed in the browser by the optional on-device session monitor.

    No images, landmarks or per-frame data are accepted.
    """

    face_present_ratio: float = Ratio
    too_close_ratio: float = Ratio
    median_distance_cm: float | None = Field(default=None, ge=15, le=150, allow_inf_nan=False)
    auto_pauses: int = Field(ge=0, le=100)
    samples: int = Field(ge=1, le=100_000)


class GameMetrics(Input):
    contrast_threshold: float | None = Field(default=None, ge=0.01, le=1, allow_inf_nan=False)
    on_target_ratio: float | None = Field(default=None, ge=0, le=1, allow_inf_nan=False)


class FinishInput(Input):
    hits: int = Field(ge=0, le=1000)
    attempts: int = Field(ge=0, le=1000)
    duration_seconds: int = Field(ge=1, le=300)
    reaction_ms: float = Field(ge=0, le=30000, allow_inf_nan=False)
    status: Literal["completed", "abandoned"]
    heatmap: Heatmap | None = None
    engagement: Engagement | None = None
    metrics: GameMetrics | None = None

    @model_validator(mode="after")
    def consistent(self) -> Self:
        if self.hits > self.attempts:
            raise ValueError("Hits cannot exceed attempts")
        if self.heatmap and (
            sum(self.heatmap.hits) > self.hits
            or sum(self.heatmap.hits) + sum(self.heatmap.misses) > self.attempts
        ):
            raise ValueError("Heatmap totals exceed the reported round totals")
        return self


class SettingsInput(Input):
    """Partial update of training settings; omitted fields are unchanged."""

    red_gain: float | None = Field(default=None, ge=0.2, le=1, allow_inf_nan=False)
    cyan_gain: float | None = Field(default=None, ge=0.2, le=1, allow_inf_nan=False)
    fellow_channel: Literal["red", "cyan"] | None = None
    contrast_mode: Literal["adaptive", "manual"] | None = None
    fellow_contrast: float | None = Field(default=None, ge=0.1, le=1, allow_inf_nan=False)
    daily_minutes_limit: int | None = Field(default=None, ge=5, le=60)
    camera_features: bool | None = None


class PlanInput(Input):
    plan: Literal["basic", "premium", "clinic"]
    simulate_success: bool = True
