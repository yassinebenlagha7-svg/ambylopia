from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import (
    audit,
    consent_map,
    parent_tenant,
    profile_or_404,
    settings_payload,
    training_settings,
)
from app.models import (
    AuthSession,
    Consent,
    ContrastChange,
    GameSession,
    Profile,
    TrainingSettings,
    User,
    now,
)
from app.schemas import ConsentInput, ProfileInput, SettingsInput
from app.security import current_user, require_role
from app.services.adaptive import clamp_contrast
from app.services.analytics import build_analytics

router = APIRouter(prefix="/api/profiles", tags=["profiles"])

MAX_PROFILES_PER_FAMILY = 5
# Display/contrast parameters a clinician may adjust; family decisions (camera use,
# daily play limit) stay with the parent.
CLINICIAN_FIELDS = {"red_gain", "cyan_gain", "fellow_channel", "contrast_mode", "fellow_contrast"}


def profile_summary(profile: Profile, consent: bool) -> dict[str, Any]:
    return {
        "id": profile.id,
        "nickname": profile.nickname,
        "avatar": profile.avatar,
        "consent": consent,
    }


@router.get("")
def list_profiles(user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    consents = consent_map(db)
    rows = db.scalars(select(Profile).order_by(Profile.created_at)).all()
    return [profile_summary(p, consents.get(p.id, False)) for p in rows]


@router.post("", status_code=201)
def create_profile(
    data: ProfileInput, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    tenant = parent_tenant(db, user)
    count = (
        db.scalar(select(func.count()).select_from(Profile).where(Profile.tenant_id == tenant)) or 0
    )
    if count >= MAX_PROFILES_PER_FAMILY:
        raise HTTPException(409, "Demo supports up to five synthetic profiles")
    profile = Profile(tenant_id=tenant, nickname=data.nickname, avatar=data.avatar)
    db.add(profile)
    db.flush()
    db.add(TrainingSettings(profile_id=profile.id, tenant_id=tenant, updated_by=user.id))
    audit(db, user, "profile_created", profile_id=profile.id)
    db.commit()
    return profile_summary(profile, False)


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
            granted=data.granted,
            actor_id=user.id,
        )
    )
    audit(db, user, "consent_granted" if data.granted else "consent_revoked", profile_id=profile.id)
    db.commit()
    return {"granted": data.granted, "version": "demo-2026-12"}


@router.get("/{profile_id}/settings")
def get_settings(
    profile_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    require_role(user, "parent", "child", "clinician")
    profile = profile_or_404(db, profile_id)
    row = training_settings(db, profile)
    db.commit()
    return settings_payload(row)


@router.patch("/{profile_id}/settings")
def update_settings(
    profile_id: UUID,
    data: SettingsInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    require_role(user, "parent", "clinician")
    changes = data.model_dump(exclude_none=True)
    if not changes:
        raise HTTPException(422, "No settings to change")
    if user.role == "clinician" and not changes.keys() <= CLINICIAN_FIELDS:
        raise HTTPException(403, "Camera use and play limits are decided by the parent")
    profile = profile_or_404(db, profile_id, lock=True)
    row = training_settings(db, profile)
    if "fellow_contrast" in changes:
        changes["fellow_contrast"] = clamp_contrast(changes["fellow_contrast"])
        if changes["fellow_contrast"] != row.fellow_contrast:
            db.add(
                ContrastChange(
                    tenant_id=profile.tenant_id,
                    profile_id=profile.id,
                    previous=row.fellow_contrast,
                    current=changes["fellow_contrast"],
                    source=user.role,
                    reason=f"Set manually by the {user.role}.",
                )
            )
    for field, value in changes.items():
        setattr(row, field, value)
    row.updated_by, row.updated_at = user.id, now()
    audit(db, user, "training_settings_changed", profile_id=profile.id, fields=sorted(changes))
    db.commit()
    return settings_payload(row)


def profile_analytics(db: Session, profile: Profile) -> dict[str, Any]:
    rows = db.scalars(
        select(GameSession)
        .where(GameSession.profile_id == profile.id)
        .order_by(GameSession.created_at.desc())
        .limit(500)
    ).all()
    row = db.get(TrainingSettings, profile.id)
    history = db.scalars(
        select(ContrastChange)
        .where(ContrastChange.profile_id == profile.id)
        .order_by(ContrastChange.created_at.desc())
        .limit(30)
    ).all()
    return build_analytics(
        rows,
        now().date(),
        contrast=row.fellow_contrast if row else None,
        daily_limit=row.daily_minutes_limit if row else None,
        contrast_history=[
            {
                "created_at": c.created_at.isoformat(),
                "previous": c.previous,
                "current": c.current,
                "source": c.source,
                "reason": c.reason,
            }
            for c in history
        ],
    )


@router.get("/{profile_id}/analytics")
def analytics(profile_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    return profile_analytics(db, profile_or_404(db, profile_id))


@router.delete("/{profile_id}", status_code=204)
def erase(
    profile_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> None:
    require_role(user, "parent")
    profile = profile_or_404(db, profile_id, lock=True)
    for account in db.scalars(select(User).where(User.profile_id == profile.id)).all():
        account.enabled = False
        db.execute(delete(AuthSession).where(AuthSession.user_id == account.id))
    for model in (GameSession, Consent, ContrastChange, TrainingSettings):
        db.execute(delete(model).where(model.profile_id == profile.id))
    db.delete(profile)
    audit(db, user, "profile_erased")
    db.commit()
