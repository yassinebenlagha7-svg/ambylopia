"""Exercises router."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Consent, Exercise, ExerciseSession, Profile
from app.schemas import ExerciseOut, ExerciseSessionOut, FinishExerciseInput, StartExerciseInput
from app.security import current_user, require_role

router = APIRouter(prefix="/exercises", tags=["exercises"])


@router.get("")
def list_exercises(user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    exercises = db.scalars(select(Exercise).where(Exercise.enabled).order_by(Exercise.type, Exercise.name)).all()
    return [
        ExerciseOut(
            id=e.id,
            name=e.name,
            type=e.type,
            description=e.description,
            instructions=e.instructions,
            target_metric=e.target_metric,
            unit=e.unit,
            min_value=e.min_value,
            max_value=e.max_value,
            config_schema=e.config_schema,
            enabled=e.enabled,
            requires_consent=e.requires_consent,
        )
        for e in exercises
    ]


@router.get("/{exercise_id}")
def get_exercise(exercise_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    exercise = db.get(Exercise, exercise_id)
    if not exercise or not exercise.enabled:
        raise HTTPException(404, "Exercise not found")
    return ExerciseOut(
        id=exercise.id,
        name=exercise.name,
        type=exercise.type,
        description=exercise.description,
        instructions=exercise.instructions,
        target_metric=exercise.target_metric,
        unit=exercise.unit,
        min_value=exercise.min_value,
        max_value=exercise.max_value,
        config_schema=exercise.config_schema,
        enabled=exercise.enabled,
        requires_consent=exercise.requires_consent,
    )


def consent_granted(db: Session, profile_id: str) -> bool:
    consent = db.scalar(
        select(Consent)
        .where(Consent.profile_id == profile_id, Consent.scope == "exercises")
        .order_by(Consent.created_at.desc(), Consent.id.desc())
        .limit(1)
    )
    return bool(consent and consent.granted)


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


@router.post("/sessions", status_code=201)
def start_exercise_session(
    profile_id: UUID,
    data: StartExerciseInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    require_role(user, "parent", "child")
    profile = profile_or_404(db, profile_id, lock=True)
    if not consent_granted(db, profile.id):
        raise HTTPException(403, "A parent must grant exercise consent before starting")

    exercise = db.get(Exercise, data.exercise_id)
    if not exercise or not exercise.enabled:
        raise HTTPException(404, "Exercise not found")
    if data.difficulty < 1 or data.difficulty > 10:
        raise HTTPException(422, "Difficulty must be between 1 and 10")

    session = ExerciseSession(
        tenant_id=profile.tenant_id,
        profile_id=profile.id,
        exercise_id=exercise.id,
        difficulty=data.difficulty,
        calibration_id=data.calibration_id,
    )
    db.add(session)
    db.flush()
    session_id = session.id
    db.commit()
    return {"id": session_id}


@router.post("/sessions/{session_id}/finish")
def finish_exercise_session(
    session_id: UUID,
    data: FinishExerciseInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    require_role(user, "parent", "child")
    session = db.get(ExerciseSession, str(session_id))
    if not session:
        raise HTTPException(404, "Session not found")
    profile_or_404(db, UUID(session.profile_id), lock=True)
    if session.status != "started":
        if all(getattr(session, field) == value for field, value in data.model_dump().items()):
            return {"score": session.score, "status": session.status}
        raise HTTPException(409, "Session already finalized with different results")
    if not consent_granted(db, session.profile_id):
        raise HTTPException(403, "Consent was revoked; results cannot be stored")

    from datetime import UTC, datetime
    elapsed = (datetime.now(UTC) - session.created_at).total_seconds()
    if data.duration_seconds > elapsed + 5:
        raise HTTPException(422, "Duration exceeds elapsed session time")

    for field, value in data.model_dump().items():
        setattr(session, field, value)
    session.status = data.status
    session.completed_at = datetime.now(UTC) if data.status == "completed" else None
    db.commit()
    return {"score": session.score, "status": data.status}


@router.get("/sessions/{session_id}")
def get_exercise_session(session_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    session = db.get(ExerciseSession, str(session_id))
    if not session:
        raise HTTPException(404, "Session not found")
    profile_or_404(db, UUID(session.profile_id))
    return ExerciseSessionOut(
        id=session.id,
        exercise_id=session.exercise_id,
        difficulty=session.difficulty,
        score=session.score,
        metric_value=session.metric_value,
        metric_unit=session.metric_unit,
        duration_seconds=session.duration_seconds,
        status=session.status,
        metrics=session.metrics,
        created_at=session.created_at,
        completed_at=session.completed_at,
    )