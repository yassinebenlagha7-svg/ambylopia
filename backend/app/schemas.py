from datetime import datetime
from typing import Any, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Login(Input):
    username: str = Field(min_length=3, max_length=64, pattern=r"^[a-z0-9_-]+$")
    password: str = Field(min_length=8, max_length=128)


class ProfileInput(Input):
    nickname: str = Field(min_length=1, max_length=32)
    avatar: Literal["fox", "owl", "bear", "cat", "panda", "rabbit", "deer", "wolf"] = "fox"
    theme: Literal["default", "space", "forest", "ocean", "sunset", "neon"] = "default"
    language: Literal["en", "fr", "ar", "tr"] = "en"
    age_group: Optional[Literal["3-5", "6-8", "9-11", "12+"]] = None
    accessibility: dict = Field(default_factory=dict)


class ConsentInput(Input):
    scope: Literal["gameplay", "exercises", "assessments", "cv_hand", "cv_gaze", "cv_head", "research"] = "gameplay"
    granted: bool
    expires_days: Optional[int] = Field(default=None, ge=1, le=365)


class StartGameInput(Input):
    game_id: str
    difficulty: int = Field(ge=1, le=10)
    calibration_id: Optional[str] = None


class FinishGameInput(Input):
    hits: int = Field(ge=0, le=10000)
    attempts: int = Field(ge=0, le=10000)
    duration_seconds: int = Field(ge=1, le=3600)
    reaction_ms: float = Field(ge=0, le=60000, allow_inf_nan=False)
    status: Literal["completed", "abandoned", "paused"]
    metrics: dict = Field(default_factory=dict)

    @model_validator(mode="after")
    def consistent(self):
        if self.hits > self.attempts:
            raise ValueError("Hits cannot exceed attempts")
        return self


class StartExerciseInput(Input):
    exercise_id: str
    difficulty: int = Field(ge=1, le=10, default=1)
    calibration_id: Optional[str] = None


class FinishExerciseInput(Input):
    metric_value: float
    metric_unit: str
    score: float = 0
    duration_seconds: int = Field(ge=1, le=3600)
    status: Literal["completed", "abandoned", "paused"]
    metrics: dict = Field(default_factory=dict)


class StartAssessmentInput(Input):
    assessment_id: str
    calibration_id: Optional[str] = None


class FinishAssessmentInput(Input):
    results: dict
    raw_data: dict = Field(default_factory=dict)
    duration_seconds: int = Field(ge=1, le=7200)
    status: Literal["completed", "abandoned"]


class CalibrationInput(Input):
    name: str = Field(min_length=1, max_length=64)
    screen_width_mm: Optional[float] = Field(default=None, gt=0)
    screen_height_mm: Optional[float] = Field(default=None, gt=0)
    screen_diagonal_inch: Optional[float] = Field(default=None, gt=0)
    ppi: Optional[float] = Field(default=None, gt=0)
    viewing_distance_cm: Optional[float] = Field(default=None, gt=0)
    red_gain: float = Field(default=1.0, ge=0.1, le=2.0)
    green_gain: float = Field(default=1.0, ge=0.1, le=2.0)
    blue_gain: float = Field(default=1.0, ge=0.1, le=2.0)
    cyan_gain: float = Field(default=1.0, ge=0.1, le=2.0)
    gamma: float = Field(default=2.2, ge=1.0, le=3.0)
    swap_channels: bool = False
    anaglyph_mode: Literal["red-cyan", "red-green", "blue-yellow"] = "red-cyan"
    is_default: bool = False


class CVSessionInput(Input):
    type: Literal["hand_tracking", "gesture_recognition", "gaze_estimation", "head_position"]
    config: dict = Field(default_factory=dict)
    consent_given: bool = False


class PlanInput(Input):
    plan: Literal["basic", "premium", "clinic", "enterprise"]
    simulate_success: bool = True
    billing_cycle: Literal["monthly", "yearly"] = "monthly"


class ResearchProtocolInput(Input):
    name: str = Field(min_length=1, max_length=128)
    description: str
    hypothesis: str
    design: dict = Field(default_factory=dict)
    inclusion_criteria: dict = Field(default_factory=dict)
    exclusion_criteria: dict = Field(default_factory=dict)
    primary_outcomes: list[str] = Field(default_factory=list)
    secondary_outcomes: list[str] = Field(default_factory=list)
    sample_size: int = Field(default=0, ge=0)
    randomization: dict = Field(default_factory=dict)
    blinding: Literal["none", "single", "double", "triple"] = "none"
    irb_number: Optional[str] = None
    irb_approval_date: Optional[datetime] = None


class ExportJobInput(Input):
    type: Literal["family", "profile", "research", "audit", "analytics"]
    format: Literal["json", "csv", "parquet"] = "json"
    scope: dict = Field(default_factory=dict)


class FeatureFlagInput(Input):
    name: str = Field(min_length=1, max_length=128)
    description: str
    enabled: bool = False
    rollout_percentage: int = Field(default=0, ge=0, le=100)
    targeting_rules: dict = Field(default_factory=dict)


# Output schemas

class UserOut(BaseModel):
    id: str
    username: str
    role: str
    email: Optional[str] = None
    mfa_enabled: bool = False
    last_login: Optional[datetime] = None
    created_at: datetime
    csrf: str


class ProfileOut(BaseModel):
    id: str
    tenant_id: str
    nickname: str
    avatar: str
    theme: str
    language: str
    age_group: Optional[str] = None
    accessibility: dict
    preferences: dict
    xp: int
    level: int
    streak_days: int
    last_active: Optional[datetime] = None
    consent: bool
    created_at: datetime
    updated_at: datetime


class GameOut(BaseModel):
    id: str
    name: str
    tag: str
    description: str
    category: str
    icon: str
    color: str
    version: str
    min_difficulty: int
    max_difficulty: int
    default_duration: int
    config_schema: dict
    enabled: bool
    requires_consent: bool


class ExerciseOut(BaseModel):
    id: str
    name: str
    type: str
    description: str
    instructions: str
    target_metric: str
    unit: str
    min_value: float
    max_value: float
    config_schema: dict
    enabled: bool
    requires_consent: bool


class AssessmentOut(BaseModel):
    id: str
    name: str
    type: str
    description: str
    protocol: dict
    target_metrics: list[str]
    enabled: bool
    requires_clinician: bool


class CalibrationOut(BaseModel):
    id: str
    profile_id: str
    name: str
    screen_width_mm: Optional[float] = None
    screen_height_mm: Optional[float] = None
    screen_diagonal_inch: Optional[float] = None
    ppi: Optional[float] = None
    viewing_distance_cm: Optional[float] = None
    red_gain: float
    green_gain: float
    blue_gain: float
    cyan_gain: float
    gamma: float
    swap_channels: bool
    anaglyph_mode: str
    validation_score: Optional[float] = None
    is_default: bool
    created_at: datetime
    updated_at: datetime


class GameSessionOut(BaseModel):
    id: str
    game_id: str
    difficulty: int
    score: int
    hits: int
    attempts: int
    duration_seconds: int
    status: str
    reaction_ms: float
    metrics: dict
    created_at: datetime
    completed_at: Optional[datetime] = None


class ExerciseSessionOut(BaseModel):
    id: str
    exercise_id: str
    difficulty: int
    score: float
    metric_value: float
    metric_unit: str
    duration_seconds: int
    status: str
    metrics: dict
    created_at: datetime
    completed_at: Optional[datetime] = None


class AssessmentSessionOut(BaseModel):
    id: str
    assessment_id: str
    clinician_id: Optional[str] = None
    status: str
    results: dict
    raw_data: dict
    duration_seconds: int
    created_at: datetime
    completed_at: Optional[datetime] = None


class CVSessionOut(BaseModel):
    id: str
    type: str
    status: str
    config: dict
    metrics: dict
    consent_given: bool
    started_at: datetime
    ended_at: Optional[datetime] = None


class AdaptationLogOut(BaseModel):
    id: str
    session_type: str
    session_id: str
    previous_difficulty: int
    recommended_difficulty: int
    reason: str
    shap_values: dict
    features: dict
    accepted: Optional[bool] = None
    created_at: datetime


class AchievementOut(BaseModel):
    id: str
    name: str
    description: str
    category: str
    icon: str
    color: str
    criteria: dict
    xp_reward: int
    rarity: str
    earned: bool = False
    earned_at: Optional[datetime] = None
    progress: dict = Field(default_factory=dict)


class AnalyticsOut(BaseModel):
    sessions: int
    minutes: float
    accuracy: int
    streak: int
    completion_rate: int
    xp: int
    level: int
    recommendation: dict
    daily: list[dict]
    history: list[dict]
    window: str
    games_played: dict[str, int]
    exercises_completed: dict[str, int]
    assessments_completed: dict[str, int]
    achievements_earned: int
    total_achievements: int


class SubscriptionOut(BaseModel):
    plan: str
    status: str
    simulated: bool
    trial_ends_at: Optional[datetime] = None
    billing_cycle: str
    price_cents: int
    currency: str
    entitlements: dict
    updated_at: datetime


class OverviewOut(BaseModel):
    accounts: int
    active_sessions: int
    events: list[dict]
    mode: str
    system_health: dict
    storage_usage: dict


class ExportJobOut(BaseModel):
    id: str
    type: str
    format: str
    scope: dict
    status: str
    file_path: Optional[str] = None
    file_size: Optional[int] = None
    expires_at: Optional[datetime] = None
    error: Optional[str] = None
    created_at: datetime
    completed_at: Optional[datetime] = None


class NotificationOut(BaseModel):
    id: str
    type: str
    title: str
    message: str
    data: dict
    read: bool
    read_at: Optional[datetime] = None
    created_at: datetime


class FeatureFlagOut(BaseModel):
    id: str
    name: str
    description: str
    enabled: bool
    rollout_percentage: int
    targeting_rules: dict
    created_at: datetime
    updated_at: datetime


class ResearchProtocolOut(BaseModel):
    id: str
    name: str
    description: str
    hypothesis: str
    design: dict
    inclusion_criteria: dict
    exclusion_criteria: dict
    primary_outcomes: list[str]
    secondary_outcomes: list[str]
    sample_size: int
    randomization: dict
    blinding: str
    irb_number: Optional[str] = None
    irb_approval_date: Optional[datetime] = None
    status: str
    version: str
    created_by: str
    created_at: datetime
    updated_at: datetime


class ResearchEnrollmentOut(BaseModel):
    id: str
    protocol_id: str
    profile_id: str
    clinician_id: str
    group: str
    consent_version: str
    consented_at: datetime
    status: str
    completed_at: Optional[datetime] = None


# Recommendation function
def recommend(results: list[tuple[int, int, int]]) -> dict:
    """Bounded, explainable game difficulty only; no health inference."""
    if not results:
        return {"level": 1, "reason": "Start with a gentle game pace.", "sample_size": 0}
    recent = results[:5]
    attempts = sum(row[1] for row in recent)
    accuracy = sum(row[0] for row in recent) / attempts if attempts else 0
    previous = recent[0][2]
    change = 1 if len(recent) >= 3 and accuracy >= 0.8 else -1 if accuracy < 0.45 else 0
    level = min(10, max(1, previous + change))
    reason = (
        "Recent game accuracy supports a slightly faster pace."
        if change > 0
        else "Try a gentler pace to keep play comfortable."
        if change < 0
        else "Keep the current pace while gathering more play results."
    )
    return {"level": level, "reason": reason, "sample_size": len(recent)}


# Advanced adaptation with explainability
def recommend_advanced(
    game_results: list[dict],
    exercise_results: list[dict],
    assessment_results: list[dict],
    cv_metrics: dict,
    current_difficulty: int,
) -> dict:
    """Advanced Bayesian adaptation with SHAP-style explainability."""
    # Simplified implementation - in production would use proper BKT/MAB
    features = {
        "recent_game_accuracy": 0.0,
        "recent_exercise_performance": 0.0,
        "assessment_trend": 0.0,
        "cv_stability": 0.0,
        "session_consistency": 0.0,
    }
    shap_values = {}

    if game_results:
        recent = game_results[:5]
        attempts = sum(r.get("attempts", 1) for r in recent)
        accuracy = sum(r.get("hits", 0) for r in recent) / attempts if attempts else 0
        features["recent_game_accuracy"] = accuracy
        shap_values["recent_game_accuracy"] = (accuracy - 0.7) * 0.4

    if exercise_results:
        recent = exercise_results[:5]
        if recent:
            performance = sum(r.get("metric_value", 0) for r in recent) / len(recent)
            features["recent_exercise_performance"] = performance
            shap_values["recent_exercise_performance"] = (performance - 0.5) * 0.3

    if assessment_results:
        recent = assessment_results[:3]
        if len(recent) >= 2:
            trend = recent[0].get("metric_value", 0) - recent[-1].get("metric_value", 0)
            features["assessment_trend"] = trend
            shap_values["assessment_trend"] = trend * 0.2

    if cv_metrics:
        stability = cv_metrics.get("pose_stability", 0.5)
        features["cv_stability"] = stability
        shap_values["cv_stability"] = (stability - 0.5) * 0.1

    # Calculate recommendation
    base_score = (
        features["recent_game_accuracy"] * 0.4
        + features["recent_exercise_performance"] * 0.3
        + (1 + features["assessment_trend"]) * 0.2
        + features["cv_stability"] * 0.1
    )

    change = 0
    if base_score >= 0.8:
        change = 1
    elif base_score < 0.45:
        change = -1

    recommended = min(10, max(1, current_difficulty + change))

    reasons = []
    for feature, value in shap_values.items():
        if abs(value) > 0.05:
            direction = "increasing" if value > 0 else "decreasing"
            reasons.append(f"{feature.replace('_', ' ').title()} suggests {direction} difficulty")

    reason = "; ".join(reasons) if reasons else "Current performance supports maintaining difficulty level."

    return {
        "level": recommended,
        "reason": reason,
        "sample_size": len(game_results) + len(exercise_results) + len(assessment_results),
        "features": features,
        "shap_values": shap_values,
        "confidence": min(0.95, 0.5 + abs(base_score - 0.5)),
    }