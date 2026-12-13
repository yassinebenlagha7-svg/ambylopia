"""Profiles router."""

from datetime import UTC, datetime, timedelta
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.models import Consent, Membership, Profile, User
from app.schemas import ConsentInput, ProfileInput, ProfileOut
from app.security import current_user, require_role

router = APIRouter(prefix="/profiles", tags=["profiles"])


def consent_granted(db: Session, profile_id: str, scope: str = "gameplay") -> bool:
    consent = db.scalar(
        select(Consent)
        .where(Consent.profile_id == profile_id, Consent.scope == scope)
        .order_by(Consent.created_at.desc(), Consent.id.desc())
        .limit(1)
    )
    return bool(consent and consent.granted)


def parent_tenant(db: Session, user: User) -> str:
    require_role(user, "parent")
    tenant = db.scalar(select(Membership.tenant_id).where(Membership.user_id == user.id))
    if not tenant:
        raise HTTPException(403, "No family membership")
    return tenant


def profile_or_404(db: Session, profile_id: UUID, lock: bool = False) -> Profile:
    if lock:
        db.execute(
            "SELECT pg_advisory_xact_lock(hashtextextended(:profile, 0))",
            {"profile": str(profile_id)},
        )
    profile = db.scalar(select(Profile).where(Profile.id == str(profile_id)))
    if not profile:
        raise HTTPException(404, "Profile not found")
    return profile


@router.get("")
def list_profiles(user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    rows = db.scalars(select(Profile).order_by(Profile.created_at)).all()
    return [
        ProfileOut(
            id=p.id,
            tenant_id=p.tenant_id,
            nickname=p.nickname,
            avatar=p.avatar,
            theme=p.theme,
            language=p.language,
            age_group=p.age_group,
            accessibility=p.accessibility,
            preferences=p.preferences,
            xp=p.xp,
            level=p.level,
            streak_days=p.streak_days,
            last_active=p.last_active,
            consent=consent_granted(db, p.id),
            created_at=p.created_at,
            updated_at=p.updated_at,
        )
        for p in rows
    ]


@router.post("", status_code=201)
def create_profile(data: ProfileInput, user: User = Depends(current_user), db: Session = Depends(get_db)):
    tenant = parent_tenant(db, user)
    count = db.scalar(select(func.count()).select_from(Profile).where(Profile.tenant_id == tenant)) or 0
    if count >= 10:
        raise HTTPException(409, "Demo supports up to ten synthetic profiles")
    profile = Profile(
        tenant_id=tenant,
        nickname=data.nickname,
        avatar=data.avatar,
        theme=data.theme,
        language=data.language,
        age_group=data.age_group,
        accessibility=data.accessibility,
    )
    db.add(profile)
    db.flush()

    # Create default calibration
    from app.models import Calibration
    calibration = Calibration(
        tenant_id=tenant,
        profile_id=profile.id,
        name="default",
        red_gain=1.0,
        cyan_gain=1.0,
        gamma=2.2,
        is_default=True,
    )
    db.add(calibration)

    db.commit()
    return ProfileOut(
        id=profile.id,
        tenant_id=profile.tenant_id,
        nickname=profile.nickname,
        avatar=profile.avatar,
        theme=profile.theme,
        language=profile.language,
        age_group=profile.age_group,
        accessibility=profile.accessibility,
        preferences=profile.preferences,
        xp=profile.xp,
        level=profile.level,
        streak_days=profile.streak_days,
        last_active=profile.last_active,
        consent=False,
        created_at=profile.created_at,
        updated_at=profile.updated_at,
    )


@router.post("/{profile_id}/consent")
def consent(
    profile_id: UUID,
    data: ConsentInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    require_role(user, "parent")
    profile = profile_or_404(db, profile_id, lock=True)
    db.add(
        Consent(
            tenant_id=profile.tenant_id,
            profile_id=profile.id,
            scope=data.scope,
            granted=data.granted,
            actor_id=user.id,
            expires_at=datetime.now(UTC) + timedelta(days=data.expires_days) if data.expires_days else None,
        )
    )
    db.commit()
    return {"granted": data.granted, "scope": data.scope, "version": "demo-2026-12"}


@router.delete("/{profile_id}", status_code=204)
def erase(profile_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent")
    profile = profile_or_404(db, profile_id, lock=True)
    linked = db.scalars(select(User).where(User.profile_id == profile.id)).all()
    for account in linked:
        account.enabled = False
        db.execute(delete(AuthSession).where(AuthSession.user_id == account.id))
    db.execute(delete(Profile).where(Profile.id == profile.id))
    db.commit()

