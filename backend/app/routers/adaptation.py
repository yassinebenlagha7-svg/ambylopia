"""Adaptive Engine router."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import AdaptationLog, GameSession, ExerciseSession, AssessmentSession, Profile
from app.schemas import AdaptationLogOut, recommend_advanced
from app.security import current_user, require_role

router = APIRouter(prefix="/adaptation", tags=["adaptation"])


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


@router.get("/recommend/{session_type}/{session_id}")
def get_recommendation(
    session_type: str,
    session_id: UUID,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Get difficulty recommendation for a completed session."""
    require_role(user, "parent", "child", "clinician")

    if session_type == "game":
        session = db.get(GameSession, str(session_id))
        if not session:
            raise HTTPException(404, "Game session not found")
        profile_or_404(db, UUID(session.profile_id))

        # Get recent results
        game_results = db.scalars(
            select(GameSession)
            .where(GameSession.profile_id == session.profile_id, GameSession.status == "completed")
            .order_by(GameSession.created_at.desc())
            .limit(10)
        ).all()
        exercise_results = db.scalars(
            select(ExerciseSession)
            .where(ExerciseSession.profile_id == session.profile_id, ExerciseSession.status == "completed")
            .order_by(ExerciseSession.created_at.desc())
            .limit(10)
        ).all()
        assessment_results = db.scalars(
            select(AssessmentSession)
            .where(AssessmentSession.profile_id == session.profile_id, AssessmentSession.status == "completed")
            .order_by(AssessmentSession.created_at.desc())
            .limit(5)
        ).all()

        # Get latest CV metrics
        from app.models import CVSession
        cv_session = db.scalar(
            select(CVSession)
            .where(CVSession.profile_id == session.profile_id)
            .order_by(CVSession.started_at.desc())
            .limit(1)
        )
        cv_metrics = cv_session.metrics if cv_session else {}

        rec = recommend_advanced(
            game_results=[{
                "hits": r.hits,
                "attempts": r.attempts,
                "difficulty": r.difficulty,
                "score": r.score,
            } for r in game_results],
            exercise_results=[{
                "metric_value": r.metric_value,
                "difficulty": r.difficulty,
            } for r in exercise_results],
            assessment_results=[{
                "metric_value": r.results.get("metric_value", 0),
            } for r in assessment_results],
            cv_metrics=cv_metrics,
            current_difficulty=session.difficulty,
        )

        # Log adaptation
        log = AdaptationLog(
            tenant_id=session.tenant_id,
            profile_id=session.profile_id,
            session_type=session_type,
            session_id=session.id,
            previous_difficulty=session.difficulty,
            recommended_difficulty=rec["level"],
            reason=rec["reason"],
            shap_values=rec.get("shap_values", {}),
            features=rec.get("features", {}),
        )
        db.add(log)
        db.commit()

        return rec

    raise HTTPException(400, "Unsupported session type")


@router.post("/recommend/{session_type}/{session_id}/accept")
def accept_recommendation(
    session_type: str,
    session_id: UUID,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Accept an adaptation recommendation."""
    require_role(user, "parent", "child", "clinician")

    log = db.scalar(
        select(AdaptationLog)
        .where(AdaptationLog.session_id == str(session_id), AdaptationLog.session_type == session_type)
        .order_by(AdaptationLog.created_at.desc())
        .limit(1)
    )
    if not log:
        raise HTTPException(404, "No recommendation found for this session")

    log.accepted = True
    db.commit()
    return {"accepted": True, "recommended_difficulty": log.recommended_difficulty}


@router.post("/recommend/{session_type}/{session_id}/reject")
def reject_recommendation(
    session_type: str,
    session_id: UUID,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Reject an adaptation recommendation."""
    require_role(user, "parent", "child", "clinician")

    log = db.scalar(
        select(AdaptationLog)
        .where(AdaptationLog.session_id == str(session_id), AdaptationLog.session_type == session_type)
        .order_by(AdaptationLog.created_at.desc())
        .limit(1)
    )
    if not log:
        raise HTTPException(404, "No recommendation found for this session")

    log.accepted = False
    db.commit()
    return {"rejected": True, "previous_difficulty": log.previous_difficulty}


@router.get("/history/{profile_id}")
def get_adaptation_history(profile_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    profile_or_404(db, profile_id)

    logs = db.scalars(
        select(AdaptationLog)
        .where(AdaptationLog.profile_id == str(profile_id))
        .order_by(AdaptationLog.created_at.desc())
        .limit(50)
    ).all()
    return [
        AdaptationLogOut(
            id=l.id,
            session_type=l.session_type,
            session_id=l.session_id,
            previous_difficulty=l.previous_difficulty,
            recommended_difficulty=l.recommended_difficulty,
            reason=l.reason,
            shap_values=l.shap_values,
            features=l.features,
            accepted=l.accepted,
            created_at=l.created_at,
        )
        for l in logs
    ]