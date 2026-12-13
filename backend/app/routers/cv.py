"""Computer Vision router."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import CVSession, FeatureFlag, Profile
from app.schemas import CVSessionInput, CVSessionOut
from app.security import current_user, require_role

router = APIRouter(prefix="/cv", tags=["computer-vision"])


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


def check_feature_flag(db: Session, flag_id: str) -> bool:
    flag = db.get(FeatureFlag, flag_id)
    return flag is not None and flag.enabled


@router.get("/features")
def list_cv_features(user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    flags = db.scalars(
        select(FeatureFlag)
        .where(FeatureFlag.id.in_(["hand_tracking", "gaze_estimation", "head_position", "gesture_recognition"]))
    ).all()
    return [
        {
            "id": f.id,
            "name": f.name,
            "description": f.description,
            "enabled": f.enabled,
            "rollout_percentage": f.rollout_percentage,
        }
        for f in flags
    ]


@router.post("/sessions", status_code=201)
def start_cv_session(
    profile_id: UUID,
    data: CVSessionInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    require_role(user, "parent", "child")
    profile = profile_or_404(db, profile_id, lock=True)

    # Check feature flag
    flag_map = {
        "hand_tracking": "hand_tracking",
        "gesture_recognition": "gesture_recognition",
        "gaze_estimation": "gaze_estimation",
        "head_position": "head_position",
    }
    if not check_feature_flag(db, flag_map.get(data.type, "")):
        raise HTTPException(403, f"{data.type} is not enabled")

    # Check consent
    from app.models import Consent
    scope_map = {
        "hand_tracking": "cv_hand",
        "gesture_recognition": "cv_hand",
        "gaze_estimation": "cv_gaze",
        "head_position": "cv_head",
    }
    consent = db.scalar(
        select(Consent)
        .where(Consent.profile_id == profile.id, Consent.scope == scope_map.get(data.type, "cv_hand"))
        .order_by(Consent.created_at.desc(), Consent.id.desc())
        .limit(1)
    )
    if not consent or not consent.granted:
        raise HTTPException(403, f"Consent required for {data.type}")

    if not data.consent_given:
        raise HTTPException(403, "Explicit consent required for camera access")

    session = CVSession(
        tenant_id=profile.tenant_id,
        profile_id=profile.id,
        type=data.type,
        config=data.config,
        consent_given=data.consent_given,
    )
    db.add(session)
    db.flush()
    session_id = session.id
    db.commit()
    return {"id": session_id}


@router.post("/sessions/{session_id}/metrics")
def update_cv_metrics(
    session_id: UUID,
    metrics: dict,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    require_role(user, "parent", "child")
    session = db.get(CVSession, str(session_id))
    if not session:
        raise HTTPException(404, "CV session not found")
    profile_or_404(db, UUID(session.profile_id), lock=True)

    session.metrics = {**session.metrics, **metrics}
    db.commit()
    return {"status": "updated"}


@router.post("/sessions/{session_id}/finish")
def finish_cv_session(
    session_id: UUID,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    require_role(user, "parent", "child")
    session = db.get(CVSession, str(session_id))
    if not session:
        raise HTTPException(404, "CV session not found")
    profile_or_404(db, UUID(session.profile_id), lock=True)

    from datetime import UTC, datetime
    session.status = "completed"
    session.ended_at = datetime.now(UTC)
    db.commit()
    return {"status": "completed"}


@router.get("/sessions/{session_id}")
def get_cv_session(session_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    session = db.get(CVSession, str(session_id))
    if not session:
        raise HTTPException(404, "CV session not found")
    profile_or_404(db, UUID(session.profile_id))
    return CVSessionOut(
        id=session.id,
        type=session.type,
        status=session.status,
        config=session.config,
        metrics=session.metrics,
        consent_given=session.consent_given,
        started_at=session.started_at,
        ended_at=session.ended_at,
    )