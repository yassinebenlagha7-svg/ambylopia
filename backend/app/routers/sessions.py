from datetime import datetime, time
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import audit, consent_granted, profile_or_404, settings_payload, training_settings
from app.models import ContrastChange, GameSession, User, now
from app.schemas import FinishInput, StartInput
from app.security import current_user, require_role
from app.services.adaptive import next_fellow_contrast

router = APIRouter(prefix="/api", tags=["sessions"])

# Fields that define a finished round; a repeated finish call must match them exactly.
RESULT_FIELDS = ("hits", "attempts", "duration_seconds", "reaction_ms", "status")


def seconds_played_today(db: Session, profile_id: str) -> int:
    midnight = datetime.combine(now().date(), time.min, tzinfo=now().tzinfo)
    return (
        db.scalar(
            select(func.coalesce(func.sum(GameSession.duration_seconds), 0)).where(
                GameSession.profile_id == profile_id, GameSession.created_at >= midnight
            )
        )
        or 0
    )


@router.post("/profiles/{profile_id}/sessions", status_code=201)
def start_session(
    profile_id: UUID,
    data: StartInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    require_role(user, "parent", "child")
    profile = profile_or_404(db, profile_id, lock=True)
    if not consent_granted(db, profile.id):
        raise HTTPException(403, "A parent must grant demo consent before play")
    settings = training_settings(db, profile)
    if seconds_played_today(db, profile.id) >= settings.daily_minutes_limit * 60:
        raise HTTPException(
            409, "Today's play time is complete. Rest your eyes and come back tomorrow."
        )
    session = GameSession(
        tenant_id=profile.tenant_id,
        profile_id=profile.id,
        game=data.game,
        difficulty=data.difficulty,
        fellow_contrast=settings.fellow_contrast,
    )
    db.add(session)
    db.flush()
    payload = {"id": session.id, "settings": settings_payload(settings)}
    db.commit()
    return payload


@router.post("/sessions/{session_id}/finish")
def finish(
    session_id: UUID,
    data: FinishInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    require_role(user, "parent", "child")
    session = db.scalar(select(GameSession).where(GameSession.id == str(session_id)))
    if not session:
        raise HTTPException(404, "Session not found")
    profile = profile_or_404(db, UUID(session.profile_id), lock=True)
    db.refresh(session)
    if session.status != "started":
        if all(getattr(session, f) == getattr(data, f) for f in RESULT_FIELDS):
            return {"score": session.score, "status": session.status, "contrast": None}
        raise HTTPException(409, "Session already finalized with different results")
    if not consent_granted(db, session.profile_id):
        raise HTTPException(403, "Consent was revoked; results cannot be stored")
    elapsed = (now() - session.created_at).total_seconds()
    if data.duration_seconds > elapsed + 5:
        raise HTTPException(422, "Duration exceeds elapsed session time")
    settings = training_settings(db, profile)
    if data.engagement and not settings.camera_features:
        raise HTTPException(403, "Camera features are turned off for this profile")
    for field in RESULT_FIELDS:
        setattr(session, field, getattr(data, field))
    session.heatmap = data.heatmap.model_dump() if data.heatmap else None
    session.engagement = data.engagement.model_dump() if data.engagement else None
    session.metrics = data.metrics.model_dump(exclude_none=True) if data.metrics else None
    session.score = data.hits * 10 * session.difficulty
    contrast = None
    if data.status == "completed" and settings.contrast_mode == "adaptive":
        step = next_fellow_contrast(settings.fellow_contrast, data.hits, data.attempts)
        contrast = {"previous": step.previous, "current": step.current, "reason": step.reason}
        if step.changed:
            settings.fellow_contrast, settings.updated_at = step.current, now()
            db.add(
                ContrastChange(
                    tenant_id=profile.tenant_id,
                    profile_id=profile.id,
                    session_id=session.id,
                    previous=step.previous,
                    current=step.current,
                    source="adaptive",
                    reason=step.reason,
                )
            )
    audit(db, user, "session_finished", session_id=session.id)
    score = session.score
    db.commit()
    return {"score": score, "status": data.status, "contrast": contrast}
