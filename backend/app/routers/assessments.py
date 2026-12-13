"""Assessments router."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Assessment, AssessmentSession, Profile, User
from app.schemas import AssessmentOut, AssessmentSessionOut, FinishAssessmentInput, StartAssessmentInput
from app.security import current_user, require_role

router = APIRouter(prefix="/assessments", tags=["assessments"])


@router.get("")
def list_assessments(user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    assessments = db.scalars(select(Assessment).where(Assessment.enabled).order_by(Assessment.type, Assessment.name)).all()
    return [
        AssessmentOut(
            id=a.id,
            name=a.name,
            type=a.type,
            description=a.description,
            protocol=a.protocol,
            target_metrics=a.target_metrics,
            enabled=a.enabled,
            requires_clinician=a.requires_clinician,
        )
        for a in assessments
    ]


@router.get("/{assessment_id}")
def get_assessment(assessment_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    assessment = db.get(Assessment, assessment_id)
    if not assessment or not assessment.enabled:
        raise HTTPException(404, "Assessment not found")
    return AssessmentOut(
        id=assessment.id,
        name=assessment.name,
        type=assessment.type,
        description=assessment.description,
        protocol=assessment.protocol,
        target_metrics=assessment.target_metrics,
        enabled=assessment.enabled,
        requires_clinician=assessment.requires_clinician,
    )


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
def start_assessment_session(
    profile_id: UUID,
    data: StartAssessmentInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    require_role(user, "parent", "child", "clinician")
    profile = profile_or_404(db, profile_id, lock=True)

    # Check clinician consent for assessments
    if user.role != "clinician":
        from app.models import Consent
        consent = db.scalar(
            select(Consent)
            .where(Consent.profile_id == profile.id, Consent.scope == "assessments")
            .order_by(Consent.created_at.desc(), Consent.id.desc())
            .limit(1)
        )
        if not consent or not consent.granted:
            raise HTTPException(403, "A parent must grant assessment consent before starting")

    assessment = db.get(Assessment, data.assessment_id)
    if not assessment or not assessment.enabled:
        raise HTTPException(404, "Assessment not found")
    if assessment.requires_clinician and user.role != "clinician":
        raise HTTPException(403, "This assessment requires clinician supervision")

    session = AssessmentSession(
        tenant_id=profile.tenant_id,
        profile_id=profile.id,
        assessment_id=assessment.id,
        clinician_id=user.id if user.role == "clinician" else None,
        calibration_id=data.calibration_id,
    )
    db.add(session)
    db.flush()
    session_id = session.id
    db.commit()
    return {"id": session_id}


@router.post("/sessions/{session_id}/finish")
def finish_assessment_session(
    session_id: UUID,
    data: FinishAssessmentInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    require_role(user, "parent", "child", "clinician")
    session = db.get(AssessmentSession, str(session_id))
    if not session:
        raise HTTPException(404, "Session not found")
    profile_or_404(db, UUID(session.profile_id), lock=True)
    if session.status != "started":
        if all(getattr(session, field) == value for field, value in data.model_dump().items()):
            return {"status": session.status}
        raise HTTPException(409, "Session already finalized with different results")

    from datetime import UTC, datetime
    elapsed = (datetime.now(UTC) - session.created_at).total_seconds()
    if data.duration_seconds > elapsed + 10:
        raise HTTPException(422, "Duration exceeds elapsed session time")

    for field, value in data.model_dump().items():
        setattr(session, field, value)
    session.status = data.status
    session.completed_at = datetime.now(UTC) if data.status == "completed" else None
    db.commit()
    return {"status": data.status}


@router.get("/sessions/{session_id}")
def get_assessment_session(session_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    session = db.get(AssessmentSession, str(session_id))
    if not session:
        raise HTTPException(404, "Session not found")
    profile_or_404(db, UUID(session.profile_id))
    return AssessmentSessionOut(
        id=session.id,
        assessment_id=session.assessment_id,
        clinician_id=session.clinician_id,
        status=session.status,
        results=session.results,
        raw_data=session.raw_data,
        duration_seconds=session.duration_seconds,
        created_at=session.created_at,
        completed_at=session.completed_at,
    )