"""Research Center router."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import ResearchProtocol, ResearchEnrollment, Profile, User
from app.schemas import ResearchProtocolInput, ResearchProtocolOut, ResearchEnrollmentOut
from app.security import current_user, require_role

router = APIRouter(prefix="/research", tags=["research"])


@router.get("/protocols")
def list_protocols(user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "clinician", "admin")
    protocols = db.scalars(select(ResearchProtocol).order_by(ResearchProtocol.created_at.desc())).all()
    return [
        ResearchProtocolOut(
            id=p.id,
            name=p.name,
            description=p.description,
            hypothesis=p.hypothesis,
            design=p.design,
            inclusion_criteria=p.inclusion_criteria,
            exclusion_criteria=p.exclusion_criteria,
            primary_outcomes=p.primary_outcomes,
            secondary_outcomes=p.secondary_outcomes,
            sample_size=p.sample_size,
            randomization=p.randomization,
            blinding=p.blinding,
            irb_number=p.irb_number,
            irb_approval_date=p.irb_approval_date,
            status=p.status,
            version=p.version,
            created_by=p.created_by,
            created_at=p.created_at,
            updated_at=p.updated_at,
        )
        for p in protocols
    ]


@router.post("/protocols", status_code=201)
def create_protocol(data: ResearchProtocolInput, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "clinician", "admin")
    protocol = ResearchProtocol(
        id=data.name.lower().replace(" ", "-"),
        name=data.name,
        description=data.description,
        hypothesis=data.hypothesis,
        design=data.design,
        inclusion_criteria=data.inclusion_criteria,
        exclusion_criteria=data.exclusion_criteria,
        primary_outcomes=data.primary_outcomes,
        secondary_outcomes=data.secondary_outcomes,
        sample_size=data.sample_size,
        randomization=data.randomization,
        blinding=data.blinding,
        irb_number=data.irb_number,
        irb_approval_date=data.irb_approval_date,
        created_by=user.id,
    )
    db.add(protocol)
    db.commit()
    return ResearchProtocolOut(
        id=protocol.id,
        name=protocol.name,
        description=protocol.description,
        hypothesis=protocol.hypothesis,
        design=protocol.design,
        inclusion_criteria=protocol.inclusion_criteria,
        exclusion_criteria=protocol.exclusion_criteria,
        primary_outcomes=protocol.primary_outcomes,
        secondary_outcomes=protocol.secondary_outcomes,
        sample_size=protocol.sample_size,
        randomization=protocol.randomization,
        blinding=protocol.blinding,
        irb_number=protocol.irb_number,
        irb_approval_date=protocol.irb_approval_date,
        status=protocol.status,
        version=protocol.version,
        created_by=protocol.created_by,
        created_at=protocol.created_at,
        updated_at=protocol.updated_at,
    )


@router.get("/protocols/{protocol_id}")
def get_protocol(protocol_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "clinician", "admin")
    protocol = db.get(ResearchProtocol, protocol_id)
    if not protocol:
        raise HTTPException(404, "Protocol not found")
    return ResearchProtocolOut(
        id=protocol.id,
        name=protocol.name,
        description=protocol.description,
        hypothesis=protocol.hypothesis,
        design=protocol.design,
        inclusion_criteria=protocol.inclusion_criteria,
        exclusion_criteria=protocol.exclusion_criteria,
        primary_outcomes=protocol.primary_outcomes,
        secondary_outcomes=protocol.secondary_outcomes,
        sample_size=protocol.sample_size,
        randomization=protocol.randomization,
        blinding=protocol.blinding,
        irb_number=protocol.irb_number,
        irb_approval_date=protocol.irb_approval_date,
        status=protocol.status,
        version=protocol.version,
        created_by=protocol.created_by,
        created_at=protocol.created_at,
        updated_at=protocol.updated_at,
    )


@router.post("/protocols/{protocol_id}/enroll", status_code=201)
def enroll_profile(
    protocol_id: str,
    profile_id: UUID,
    group: str = "control",
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    require_role(user, "clinician")
    protocol = db.get(ResearchProtocol, protocol_id)
    if not protocol:
        raise HTTPException(404, "Protocol not found")
    profile = db.get(Profile, str(profile_id))
    if not profile:
        raise HTTPException(404, "Profile not found")

    enrollment = ResearchEnrollment(
        protocol_id=protocol.id,
        profile_id=profile.id,
        clinician_id=user.id,
        group=group,
        consent_version="demo-2026-12",
    )
    db.add(enrollment)
    db.commit()
    return ResearchEnrollmentOut(
        id=enrollment.id,
        protocol_id=enrollment.protocol_id,
        profile_id=enrollment.profile_id,
        clinician_id=enrollment.clinician_id,
        group=enrollment.group,
        consent_version=enrollment.consent_version,
        consented_at=enrollment.consented_at,
        status=enrollment.status,
        completed_at=enrollment.completed_at,
    )


@router.get("/protocols/{protocol_id}/enrollments")
def list_enrollments(protocol_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "clinician", "admin")
    protocol = db.get(ResearchProtocol, protocol_id)
    if not protocol:
        raise HTTPException(404, "Protocol not found")
    enrollments = db.scalars(
        select(ResearchEnrollment).where(ResearchEnrollment.protocol_id == protocol_id)
    ).all()
    return [
        ResearchEnrollmentOut(
            id=e.id,
            protocol_id=e.protocol_id,
            profile_id=e.profile_id,
            clinician_id=e.clinician_id,
            group=e.group,
            consent_version=e.consent_version,
            consented_at=e.consented_at,
            status=e.status,
            completed_at=e.completed_at,
        )
        for e in enrollments
    ]


@router.get("/export/{profile_id}")
def export_research_data(
    profile_id: UUID,
    format: str = "json",
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    require_role(user, "clinician", "admin")
    profile = db.get(Profile, str(profile_id))
    if not profile:
        raise HTTPException(404, "Profile not found")

    # Anonymize data
    from app.models import GameSession, ExerciseSession, AssessmentSession
    game_sessions = db.scalars(
        select(GameSession).where(GameSession.profile_id == profile.id, GameSession.status == "completed")
    ).all()
    exercise_sessions = db.scalars(
        select(ExerciseSession).where(ExerciseSession.profile_id == profile.id, ExerciseSession.status == "completed")
    ).all()
    assessment_sessions = db.scalars(
        select(AssessmentSession).where(AssessmentSession.profile_id == profile.id, AssessmentSession.status == "completed")
    ).all()

    data = {
        "profile": {
            "age_group": profile.age_group,
            "language": profile.language,
            "xp": profile.xp,
            "level": profile.level,
        },
        "game_sessions": [
            {
                "game_id": r.game_id,
                "difficulty": r.difficulty,
                "score": r.score,
                "hits": r.hits,
                "attempts": r.attempts,
                "duration_seconds": r.duration_seconds,
                "reaction_ms": r.reaction_ms,
                "metrics": r.metrics,
                "created_at": r.created_at.isoformat(),
            }
            for r in game_sessions
        ],
        "exercise_sessions": [
            {
                "exercise_id": r.exercise_id,
                "difficulty": r.difficulty,
                "metric_value": r.metric_value,
                "metric_unit": r.metric_unit,
                "duration_seconds": r.duration_seconds,
                "metrics": r.metrics,
                "created_at": r.created_at.isoformat(),
            }
            for r in exercise_sessions
        ],
        "assessment_sessions": [
            {
                "assessment_id": r.assessment_id,
                "results": r.results,
                "duration_seconds": r.duration_seconds,
                "created_at": r.created_at.isoformat(),
            }
            for r in assessment_sessions
        ],
        "exported_at": datetime.now(UTC).isoformat(),
        "anonymized": True,
    }

    if format == "json":
        return data
    # CSV/Parquet would require additional libraries
    raise HTTPException(501, "Format not implemented")