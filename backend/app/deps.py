"""Shared request helpers: tenancy lookups, consent and audit logging."""

from typing import Any
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.models import AuditEvent, Consent, Membership, Profile, TrainingSettings, User
from app.security import require_role


def audit(db: Session, user: User, action: str, **detail: Any) -> None:
    db.add(AuditEvent(actor_id=user.id, action=action, detail=detail))


def profile_or_404(db: Session, profile_id: UUID, lock: bool = False) -> Profile:
    """Profile visible to the current identity (RLS hides other families' rows)."""
    if lock:
        # Serialises writes per profile (consent, sessions, settings) without table locks.
        db.execute(
            text("SELECT pg_advisory_xact_lock(hashtextextended(:profile, 0))"),
            {"profile": str(profile_id)},
        )
    profile = db.scalar(select(Profile).where(Profile.id == str(profile_id)))
    if not profile:
        raise HTTPException(404, "Profile not found")
    return profile


def consent_granted(db: Session, profile_id: str) -> bool:
    consent = db.scalar(
        select(Consent)
        .where(Consent.profile_id == profile_id)
        .order_by(Consent.created_at.desc(), Consent.id.desc())
        .limit(1)
    )
    return bool(consent and consent.granted)


def consent_map(db: Session) -> dict[str, bool]:
    """Latest consent decision for every visible profile, in one query."""
    rows = db.execute(
        text(
            "SELECT DISTINCT ON (profile_id) profile_id, granted FROM consents "
            "ORDER BY profile_id, created_at DESC, id DESC"
        )
    ).all()
    return {str(row[0]): bool(row[1]) for row in rows}


def parent_tenant(db: Session, user: User) -> str:
    require_role(user, "parent")
    tenant = db.scalar(select(Membership.tenant_id).where(Membership.user_id == user.id))
    if not tenant:
        raise HTTPException(403, "No family membership")
    return tenant


def training_settings(db: Session, profile: Profile) -> TrainingSettings:
    """Settings row for a profile, created with defaults if it does not exist yet."""
    row = db.get(TrainingSettings, profile.id)
    if row is None:
        row = TrainingSettings(profile_id=profile.id, tenant_id=profile.tenant_id)
        db.add(row)
        db.flush()
    return row


def settings_payload(row: TrainingSettings) -> dict[str, Any]:
    return {
        "red_gain": row.red_gain,
        "cyan_gain": row.cyan_gain,
        "fellow_channel": row.fellow_channel,
        "contrast_mode": row.contrast_mode,
        "fellow_contrast": row.fellow_contrast,
        "daily_minutes_limit": row.daily_minutes_limit,
        "camera_features": row.camera_features,
        "updated_at": row.updated_at.isoformat(),
    }
