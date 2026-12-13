import uuid
from datetime import UTC, datetime
from enum import Enum
from typing import Optional

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Enum as SQLEnum,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Index,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def now() -> datetime:
    return datetime.now(UTC)


def new_id() -> str:
    return str(uuid.uuid4())


class Base(DeclarativeBase):
    pass


class Role(str, Enum):
    PARENT = "parent"
    CHILD = "child"
    CLINICIAN = "clinician"
    ADMIN = "admin"


class GameStatus(str, Enum):
    STARTED = "started"
    COMPLETED = "completed"
    ABANDONED = "abandoned"
    PAUSED = "paused"


class ConsentStatus(str, Enum):
    GRANTED = "granted"
    REVOKED = "revoked"
    EXPIRED = "expired"


class SubscriptionPlan(str, Enum):
    BASIC = "basic"
    PREMIUM = "premium"
    CLINIC = "clinic"
    ENTERPRISE = "enterprise"


class SubscriptionStatus(str, Enum):
    ACTIVE = "active"
    CANCELLED = "cancelled"
    PAST_DUE = "past_due"
    TRIALING = "trialing"
    EXPIRED = "expired"


class GameCategory(str, Enum):
    COORDINATION = "coordination"
    TIMING_FOCUS = "timing_focus"
    PATTERN_PLAY = "pattern_play"
    MEMORY = "memory"
    RHYTHM = "rhythm"
    MAZE_TRACKING = "maze_tracking"
    AIMING = "aiming"
    NURTURING = "nurturing"


class ExerciseType(str, Enum):
    FUSION = "fusion"
    STEREO_DEPTH = "stereo_depth"
    SUPPRESSION = "suppression"
    CONTRAST = "contrast"
    VERGENCE = "vergence"
    ACCOMMODATION = "accommodation"


class AssessmentType(str, Enum):
    VISUAL_ACUITY = "visual_acuity"
    CONTRAST_SENSITIVITY = "contrast_sensitivity"
    STEREOACUITY = "stereoacuity"
    SUPPRESSION_MAPPING = "suppression_mapping"
    FIXATION_STABILITY = "fixation_stability"
    READING_SPEED = "reading_speed"


class CVSessionType(str, Enum):
    HAND_TRACKING = "hand_tracking"
    GESTURE_RECOGNITION = "gesture_recognition"
    GAZE_ESTIMATION = "gaze_estimation"
    HEAD_POSITION = "head_position"


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(256))
    role: Mapped[str] = mapped_column(SQLEnum(Role), default=Role.PARENT)
    profile_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("profiles.id"), nullable=True)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    mfa_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    mfa_secret: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    last_login: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)


class Membership(Base):
    __tablename__ = "memberships"
    __table_args__ = (UniqueConstraint("user_id", "tenant_id", name="uq_membership_user_tenant"),)
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    tenant_id: Mapped[str] = mapped_column(String(36), index=True)
    role: Mapped[str] = mapped_column(String(32), default="member")
    invited_by: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class AuthSession(Base):
    __tablename__ = "auth_sessions"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    csrf: Mapped[str] = mapped_column(String(64))
    device_info: Mapped[Optional[dict]] = mapped_column(JSON, default=dict)
    ip_address: Mapped[Optional[str]] = mapped_column(String(45), nullable=True)
    user_agent: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    last_activity: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Profile(Base):
    __tablename__ = "profiles"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    tenant_id: Mapped[str] = mapped_column(String(36), index=True)
    nickname: Mapped[str] = mapped_column(String(32))
    avatar: Mapped[str] = mapped_column(String(16), default="fox")
    theme: Mapped[str] = mapped_column(String(32), default="default")
    language: Mapped[str] = mapped_column(String(8), default="en")
    age_group: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)
    accessibility: Mapped[dict] = mapped_column(JSON, default=dict)
    preferences: Mapped[dict] = mapped_column(JSON, default=dict)
    xp: Mapped[int] = mapped_column(Integer, default=0)
    level: Mapped[int] = mapped_column(Integer, default=1)
    streak_days: Mapped[int] = mapped_column(Integer, default=0)
    last_active: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)

    # Relationships
    consents: Mapped[list["Consent"]] = relationship(back_populates="profile", cascade="all, delete-orphan")
    game_sessions: Mapped[list["GameSession"]] = relationship(back_populates="profile", cascade="all, delete-orphan")
    exercise_sessions: Mapped[list["ExerciseSession"]] = relationship(back_populates="profile", cascade="all, delete-orphan")
    assessment_sessions: Mapped[list["AssessmentSession"]] = relationship(back_populates="profile", cascade="all, delete-orphan")
    calibrations: Mapped[list["Calibration"]] = relationship(back_populates="profile", cascade="all, delete-orphan")
    achievements: Mapped[list["ProfileAchievement"]] = relationship(back_populates="profile", cascade="all, delete-orphan")
    cv_sessions: Mapped[list["CVSession"]] = relationship(back_populates="profile", cascade="all, delete-orphan")


class Consent(Base):
    __tablename__ = "consents"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    tenant_id: Mapped[str] = mapped_column(String(36), index=True)
    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    scope: Mapped[str] = mapped_column(String(64), default="gameplay")
    granted: Mapped[bool] = mapped_column(Boolean, default=False)
    version: Mapped[str] = mapped_column(String(20), default="demo-2026-12")
    actor_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    ip_address: Mapped[Optional[str]] = mapped_column(String(45), nullable=True)
    user_agent: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    profile: Mapped["Profile"] = relationship(back_populates="consents")


class Game(Base):
    __tablename__ = "games"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(128))
    tag: Mapped[str] = mapped_column(String(32))
    description: Mapped[str] = mapped_column(Text)
    category: Mapped[str] = mapped_column(SQLEnum(GameCategory))
    icon: Mapped[str] = mapped_column(String(8))
    color: Mapped[str] = mapped_column(String(16))
    version: Mapped[str] = mapped_column(String(16), default="1.0.0")
    min_difficulty: Mapped[int] = mapped_column(Integer, default=1)
    max_difficulty: Mapped[int] = mapped_column(Integer, default=10)
    default_duration: Mapped[int] = mapped_column(Integer, default=60)
    config_schema: Mapped[dict] = mapped_column(JSON, default=dict)
    assets: Mapped[dict] = mapped_column(JSON, default=dict)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    requires_consent: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)


class GameSession(Base):
    __tablename__ = "game_sessions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    tenant_id: Mapped[str] = mapped_column(String(36), index=True)
    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    game_id: Mapped[str] = mapped_column(ForeignKey("games.id"), index=True)
    difficulty: Mapped[int] = mapped_column(Integer)
    score: Mapped[int] = mapped_column(Integer, default=0)
    hits: Mapped[int] = mapped_column(Integer, default=0)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    duration_seconds: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(SQLEnum(GameStatus), default=GameStatus.STARTED)
    reaction_ms: Mapped[float] = mapped_column(Float, default=0)
    metrics: Mapped[dict] = mapped_column(JSON, default=dict)
    calibration_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("calibrations.id"), nullable=True)
    cv_session_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("cv_sessions.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    profile: Mapped["Profile"] = relationship(back_populates="game_sessions")
    game: Mapped["Game"] = relationship()
    calibration: Mapped[Optional["Calibration"]] = relationship()
    cv_session: Mapped[Optional["CVSession"]] = relationship()


class Exercise(Base):
    __tablename__ = "exercises"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(128))
    type: Mapped[str] = mapped_column(SQLEnum(ExerciseType))
    description: Mapped[str] = mapped_column(Text)
    instructions: Mapped[str] = mapped_column(Text)
    target_metric: Mapped[str] = mapped_column(String(64))
    unit: Mapped[str] = mapped_column(String(32))
    min_value: Mapped[float] = mapped_column(Float)
    max_value: Mapped[float] = mapped_column(Float)
    config_schema: Mapped[dict] = mapped_column(JSON, default=dict)
    version: Mapped[str] = mapped_column(String(16), default="1.0.0")
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    requires_consent: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)


class ExerciseSession(Base):
    __tablename__ = "exercise_sessions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    tenant_id: Mapped[str] = mapped_column(String(36), index=True)
    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    exercise_id: Mapped[str] = mapped_column(ForeignKey("exercises.id"), index=True)
    difficulty: Mapped[int] = mapped_column(Integer, default=1)
    score: Mapped[float] = mapped_column(Float, default=0)
    metric_value: Mapped[float] = mapped_column(Float, default=0)
    metric_unit: Mapped[str] = mapped_column(String(32))
    duration_seconds: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(SQLEnum(GameStatus), default=GameStatus.STARTED)
    metrics: Mapped[dict] = mapped_column(JSON, default=dict)
    calibration_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("calibrations.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    profile: Mapped["Profile"] = relationship(back_populates="exercise_sessions")
    exercise: Mapped["Exercise"] = relationship()
    calibration: Mapped[Optional["Calibration"]] = relationship()


class Assessment(Base):
    __tablename__ = "assessments"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(128))
    type: Mapped[str] = mapped_column(SQLEnum(AssessmentType))
    description: Mapped[str] = mapped_column(Text)
    protocol: Mapped[dict] = mapped_column(JSON, default=dict)
    jspsych_timeline: Mapped[dict] = mapped_column(JSON, default=dict)
    target_metrics: Mapped[list[str]] = mapped_column(JSON, default=list)
    version: Mapped[str] = mapped_column(String(16), default="1.0.0")
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    requires_clinician: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)


class AssessmentSession(Base):
    __tablename__ = "assessment_sessions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    tenant_id: Mapped[str] = mapped_column(String(36), index=True)
    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    assessment_id: Mapped[str] = mapped_column(ForeignKey("assessments.id"), index=True)
    clinician_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id"), nullable=True)
    status: Mapped[str] = mapped_column(SQLEnum(GameStatus), default=GameStatus.STARTED)
    results: Mapped[dict] = mapped_column(JSON, default=dict)
    raw_data: Mapped[dict] = mapped_column(JSON, default=dict)
    duration_seconds: Mapped[int] = mapped_column(Integer, default=0)
    calibration_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("calibrations.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    profile: Mapped["Profile"] = relationship(back_populates="assessment_sessions")
    assessment: Mapped["Assessment"] = relationship()
    clinician: Mapped[Optional["User"]] = relationship()
    calibration: Mapped[Optional["Calibration"]] = relationship()


class Calibration(Base):
    __tablename__ = "calibrations"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    tenant_id: Mapped[str] = mapped_column(String(36), index=True)
    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(64), default="default")
    screen_width_mm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    screen_height_mm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    screen_diagonal_inch: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    ppi: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    viewing_distance_cm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    red_gain: Mapped[float] = mapped_column(Float, default=1.0)
    green_gain: Mapped[float] = mapped_column(Float, default=1.0)
    blue_gain: Mapped[float] = mapped_column(Float, default=1.0)
    cyan_gain: Mapped[float] = mapped_column(Float, default=1.0)
    gamma: Mapped[float] = mapped_column(Float, default=2.2)
    swap_channels: Mapped[bool] = mapped_column(Boolean, default=False)
    anaglyph_mode: Mapped[str] = mapped_column(String(16), default="red-cyan")
    validation_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)

    profile: Mapped["Profile"] = relationship(back_populates="calibrations")


class CVSession(Base):
    __tablename__ = "cv_sessions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    tenant_id: Mapped[str] = mapped_column(String(36), index=True)
    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    type: Mapped[str] = mapped_column(SQLEnum(CVSessionType))
    status: Mapped[str] = mapped_column(SQLEnum(GameStatus), default=GameStatus.STARTED)
    config: Mapped[dict] = mapped_column(JSON, default=dict)
    metrics: Mapped[dict] = mapped_column(JSON, default=dict)
    consent_given: Mapped[bool] = mapped_column(Boolean, default=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    ended_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    profile: Mapped["Profile"] = relationship(back_populates="cv_sessions")


class AdaptationLog(Base):
    __tablename__ = "adaptation_logs"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    tenant_id: Mapped[str] = mapped_column(String(36), index=True)
    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    session_type: Mapped[str] = mapped_column(String(32))
    session_id: Mapped[str] = mapped_column(String(36), index=True)
    previous_difficulty: Mapped[int] = mapped_column(Integer)
    recommended_difficulty: Mapped[int] = mapped_column(Integer)
    reason: Mapped[str] = mapped_column(Text)
    shap_values: Mapped[dict] = mapped_column(JSON, default=dict)
    features: Mapped[dict] = mapped_column(JSON, default=dict)
    accepted: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)


class Achievement(Base):
    __tablename__ = "achievements"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(128))
    description: Mapped[str] = mapped_column(Text)
    category: Mapped[str] = mapped_column(String(32))
    icon: Mapped[str] = mapped_column(String(8))
    color: Mapped[str] = mapped_column(String(16))
    criteria: Mapped[dict] = mapped_column(JSON, default=dict)
    xp_reward: Mapped[int] = mapped_column(Integer, default=0)
    rarity: Mapped[str] = mapped_column(String(16), default="common")
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class ProfileAchievement(Base):
    __tablename__ = "profile_achievements"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    achievement_id: Mapped[str] = mapped_column(ForeignKey("achievements.id"), index=True)
    earned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    progress: Mapped[dict] = mapped_column(JSON, default=dict)

    profile: Mapped["Profile"] = relationship(back_populates="achievements")
    achievement: Mapped["Achievement"] = relationship()

    __table_args__ = (UniqueConstraint("profile_id", "achievement_id", name="uq_profile_achievement"),)


class Subscription(Base):
    __tablename__ = "subscriptions"
    tenant_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    plan: Mapped[str] = mapped_column(SQLEnum(SubscriptionPlan), default=SubscriptionPlan.BASIC)
    status: Mapped[str] = mapped_column(SQLEnum(SubscriptionStatus), default=SubscriptionStatus.ACTIVE)
    simulated: Mapped[bool] = mapped_column(Boolean, default=True)
    trial_ends_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    billing_cycle: Mapped[str] = mapped_column(String(16), default="monthly")
    price_cents: Mapped[int] = mapped_column(Integer, default=0)
    currency: Mapped[str] = mapped_column(String(3), default="USD")
    payment_method_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    customer_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    entitlements: Mapped[dict] = mapped_column(JSON, default=dict)
    metadata: Mapped[dict] = mapped_column(JSON, default=dict)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class ResearchProtocol(Base):
    __tablename__ = "research_protocols"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(128))
    description: Mapped[str] = mapped_column(Text)
    hypothesis: Mapped[str] = mapped_column(Text)
    design: Mapped[dict] = mapped_column(JSON, default=dict)
    inclusion_criteria: Mapped[dict] = mapped_column(JSON, default=dict)
    exclusion_criteria: Mapped[dict] = mapped_column(JSON, default=dict)
    primary_outcomes: Mapped[list[str]] = mapped_column(JSON, default=list)
    secondary_outcomes: Mapped[list[str]] = mapped_column(JSON, default=list)
    sample_size: Mapped[int] = mapped_column(Integer, default=0)
    randomization: Mapped[dict] = mapped_column(JSON, default=dict)
    blinding: Mapped[str] = mapped_column(String(32), default="none")
    irb_number: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    irb_approval_date: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="draft")
    version: Mapped[str] = mapped_column(String(16), default="1.0.0")
    created_by: Mapped[str] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)


class ResearchEnrollment(Base):
    __tablename__ = "research_enrollments"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    protocol_id: Mapped[str] = mapped_column(ForeignKey("research_protocols.id"), index=True)
    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    clinician_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    group: Mapped[str] = mapped_column(String(32), default="control")
    consent_version: Mapped[str] = mapped_column(String(20))
    consented_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    status: Mapped[str] = mapped_column(String(32), default="active")
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class AuditEvent(Base):
    __tablename__ = "audit_events"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    actor_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id"), nullable=True, index=True)
    action: Mapped[str] = mapped_column(String(64), index=True)
    resource_type: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    resource_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    detail: Mapped[dict] = mapped_column(JSON, default=dict)
    ip_address: Mapped[Optional[str]] = mapped_column(String(45), nullable=True)
    user_agent: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    session_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    risk_level: Mapped[str] = mapped_column(String(16), default="low")
    compliance_tags: Mapped[list[str]] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)

    __table_args__ = (
        Index("ix_audit_actor_created", "actor_id", "created_at"),
        Index("ix_audit_action_created", "action", "created_at"),
    )


class ExportJob(Base):
    __tablename__ = "export_jobs"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    tenant_id: Mapped[str] = mapped_column(String(36), index=True)
    requested_by: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    type: Mapped[str] = mapped_column(String(32))
    format: Mapped[str] = mapped_column(String(16), default="json")
    scope: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(String(32), default="pending")
    file_path: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    file_size: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class Notification(Base):
    __tablename__ = "notifications"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    tenant_id: Mapped[str] = mapped_column(String(36), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    type: Mapped[str] = mapped_column(String(32))
    title: Mapped[str] = mapped_column(String(128))
    message: Mapped[str] = mapped_column(Text)
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    read: Mapped[bool] = mapped_column(Boolean, default=False)
    read_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)


class FeatureFlag(Base):
    __tablename__ = "feature_flags"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(128))
    description: Mapped[str] = mapped_column(Text)
    enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    rollout_percentage: Mapped[int] = mapped_column(Integer, default=0)
    targeting_rules: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)


# Indexes for performance
Index("ix_game_sessions_profile_created", "game_sessions", "profile_id", "created_at")
Index("ix_exercise_sessions_profile_created", "exercise_sessions", "profile_id", "created_at")
Index("ix_assessment_sessions_profile_created", "assessment_sessions", "profile_id", "created_at")
Index("ix_cv_sessions_profile_created", "cv_sessions", "profile_id", "created_at")
Index("ix_adaptation_logs_profile_created", "adaptation_logs", "profile_id", "created_at")