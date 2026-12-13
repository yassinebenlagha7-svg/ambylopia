"""Admin router."""

from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import AuditEvent, AuthSession, FeatureFlag, Profile, Subscription, User
from app.schemas import FeatureFlagInput, FeatureFlagOut, OverviewOut
from app.security import current_user, require_role

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/overview")
def admin_overview(user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "admin")
    events = db.scalars(select(AuditEvent).order_by(AuditEvent.created_at.desc()).limit(100)).all()

    # System health
    db_health = db.execute("SELECT 1").scalar() == 1
    total_users = db.scalar(select(func.count()).select_from(User)) or 0
    active_sessions = db.scalar(
        select(func.count()).select_from(AuthSession).where(AuthSession.expires_at > datetime.now(UTC))
    ) or 0
    total_families = db.scalar(select(func.count()).select_from(Subscription)) or 0

    return OverviewOut(
        accounts=total_users,
        active_sessions=active_sessions,
        events=[{"action": e.action, "created_at": e.created_at.isoformat(), "actor_id": e.actor_id} for e in events],
        mode="Synthetic profiles only; no medical claims",
        system_health={
            "database": "healthy" if db_health else "unhealthy",
            "total_users": total_users,
            "active_sessions": active_sessions,
            "total_families": total_families,
        },
        storage_usage={
            "profiles": db.scalar(select(func.count()).select_from(Profile)) or 0,
            "game_sessions": db.scalar(select(func.count()).select_from(GameSession)) or 0,
            "exercise_sessions": db.scalar(select(func.count()).select_from(ExerciseSession)) or 0,
            "assessment_sessions": db.scalar(select(func.count()).select_from(AssessmentSession)) or 0,
        },
    )


@router.get("/audit")
def audit_logs(
    limit: int = 100,
    offset: int = 0,
    action: str | None = None,
    actor_id: str | None = None,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    require_role(user, "admin")
    query = select(AuditEvent).order_by(AuditEvent.created_at.desc())
    if action:
        query = query.where(AuditEvent.action == action)
    if actor_id:
        query = query.where(AuditEvent.actor_id == actor_id)
    query = query.limit(limit).offset(offset)
    events = db.scalars(query).all()
    return [
        {
            "id": e.id,
            "actor_id": e.actor_id,
            "action": e.action,
            "resource_type": e.resource_type,
            "resource_id": e.resource_id,
            "detail": e.detail,
            "ip_address": e.ip_address,
            "risk_level": e.risk_level,
            "compliance_tags": e.compliance_tags,
            "created_at": e.created_at.isoformat(),
        }
        for e in events
    ]


@router.get("/users")
def list_users(user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "admin")
    users = db.scalars(select(User).order_by(User.created_at.desc())).all()
    return [
        {
            "id": u.id,
            "username": u.username,
            "email": u.email,
            "role": u.role,
            "enabled": u.enabled,
            "mfa_enabled": u.mfa_enabled,
            "last_login": u.last_login.isoformat() if u.last_login else None,
            "created_at": u.created_at.isoformat(),
        }
        for u in users
    ]


@router.patch("/users/{user_id}/role")
def update_user_role(user_id: UUID, role: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "admin")
    target = db.get(User, str(user_id))
    if not target:
        raise HTTPException(404, "User not found")
    valid_roles = ["parent", "child", "clinician", "admin"]
    if role not in valid_roles:
        raise HTTPException(422, f"Invalid role. Must be one of: {valid_roles}")
    target.role = role
    db.commit()
    return {"id": target.id, "role": target.role}


@router.get("/feature-flags")
def list_feature_flags(user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "admin")
    flags = db.scalars(select(FeatureFlag).order_by(FeatureFlag.id)).all()
    return [
        FeatureFlagOut(
            id=f.id,
            name=f.name,
            description=f.description,
            enabled=f.enabled,
            rollout_percentage=f.rollout_percentage,
            targeting_rules=f.targeting_rules,
            created_at=f.created_at,
            updated_at=f.updated_at,
        )
        for f in flags
    ]


@router.post("/feature-flags", status_code=201)
def create_feature_flag(data: FeatureFlagInput, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "admin")
    flag = FeatureFlag(
        id=data.name.lower().replace(" ", "-"),
        name=data.name,
        description=data.description,
        enabled=data.enabled,
        rollout_percentage=data.rollout_percentage,
        targeting_rules=data.targeting_rules,
    )
    db.add(flag)
    db.commit()
    return FeatureFlagOut(
        id=flag.id,
        name=flag.name,
        description=flag.description,
        enabled=flag.enabled,
        rollout_percentage=flag.rollout_percentage,
        targeting_rules=flag.targeting_rules,
        created_at=flag.created_at,
        updated_at=flag.updated_at,
    )


@router.patch("/feature-flags/{flag_id}")
def update_feature_flag(flag_id: str, data: FeatureFlagInput, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "admin")
    flag = db.get(FeatureFlag, flag_id)
    if not flag:
        raise HTTPException(404, "Feature flag not found")
    for field, value in data.model_dump().items():
        setattr(flag, field, value)
    db.commit()
    return FeatureFlagOut(
        id=flag.id,
        name=flag.name,
        description=flag.description,
        enabled=flag.enabled,
        rollout_percentage=flag.rollout_percentage,
        targeting_rules=flag.targeting_rules,
        created_at=flag.created_at,
        updated_at=flag.updated_at,
    )


@router.get("/subscriptions")
def list_subscriptions(user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "admin")
    subs = db.scalars(select(Subscription).order_by(Subscription.updated_at.desc())).all()
    return [
        {
            "tenant_id": s.tenant_id,
            "plan": s.plan,
            "status": s.status,
            "simulated": s.simulated,
            "price_cents": s.price_cents,
            "currency": s.currency,
            "entitlements": s.entitlements,
            "updated_at": s.updated_at.isoformat(),
        }
        for s in subs
    ]