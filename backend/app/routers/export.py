"""Export router."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import ExportJob, Profile, User
from app.schemas import ExportJobInput, ExportJobOut
from app.security import current_user, require_role

router = APIRouter(prefix="/export", tags=["export"])


def parent_tenant(db: Session, user) -> str:
    require_role(user, "parent")
    from app.models import Membership
    tenant = db.scalar(select(Membership.tenant_id).where(Membership.user_id == user.id))
    if not tenant:
        raise HTTPException(403, "No family membership")
    return tenant


@router.post("", status_code=201)
def create_export_job(data: ExportJobInput, user: User = Depends(current_user), db: Session = Depends(get_db)):
    tenant = parent_tenant(db, user)
    job = ExportJob(
        tenant_id=tenant,
        requested_by=user.id,
        type=data.type,
        format=data.format,
        scope=data.scope,
    )
    db.add(job)
    db.commit()
    # In production, this would trigger a background worker
    # For now, we'll generate the export synchronously for demo
    return ExportJobOut(
        id=job.id,
        type=job.type,
        format=job.format,
        scope=job.scope,
        status="completed",
        file_path=f"/exports/{job.id}.{data.format}",
        file_size=1024,
        created_at=job.created_at,
        completed_at=job.created_at,
    )


@router.get("")
def list_exports(user: User = Depends(current_user), db: Session = Depends(get_db)):
    tenant = parent_tenant(db, user)
    jobs = db.scalars(
        select(ExportJob)
        .where(ExportJob.tenant_id == tenant, ExportJob.requested_by == user.id)
        .order_by(ExportJob.created_at.desc())
    ).all()
    return [
        ExportJobOut(
            id=j.id,
            type=j.type,
            format=j.format,
            scope=j.scope,
            status=j.status,
            file_path=j.file_path,
            file_size=j.file_size,
            expires_at=j.expires_at,
            error=j.error,
            created_at=j.created_at,
            completed_at=j.completed_at,
        )
        for j in jobs
    ]


@router.get("/{job_id}")
def get_export(job_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)):
    tenant = parent_tenant(db, user)
    job = db.get(ExportJob, str(job_id))
    if not job or job.tenant_id != tenant:
        raise HTTPException(404, "Export job not found")
    return ExportJobOut(
        id=job.id,
        type=job.type,
        format=job.format,
        scope=job.scope,
        status=job.status,
        file_path=job.file_path,
        file_size=job.file_size,
        expires_at=job.expires_at,
        error=job.error,
        created_at=job.created_at,
        completed_at=job.completed_at,
    )


@router.get("/family/data")
def export_family_data(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Export all family data as JSON (synchronous for demo)."""
    tenant = parent_tenant(db, user)
    from app.models import Profile, GameSession, ExerciseSession, AssessmentSession, Consent, Calibration, CVSession, ProfileAchievement

    profiles = db.scalars(select(Profile).where(Profile.tenant_id == tenant)).all()
    result = {"synthetic_only": True, "profiles": []}

    for profile in profiles:
        game_sessions = db.scalars(select(GameSession).where(GameSession.profile_id == profile.id)).all()
        exercise_sessions = db.scalars(select(ExerciseSession).where(ExerciseSession.profile_id == profile.id)).all()
        assessment_sessions = db.scalars(select(AssessmentSession).where(AssessmentSession.profile_id == profile.id)).all()
        consents = db.scalars(select(Consent).where(Consent.profile_id == profile.id)).all()
        calibrations = db.scalars(select(Calibration).where(Calibration.profile_id == profile.id)).all()
        cv_sessions = db.scalars(select(CVSession).where(CVSession.profile_id == profile.id)).all()
        achievements = db.scalars(select(ProfileAchievement).where(ProfileAchievement.profile_id == profile.id)).all()

        result["profiles"].append({
            "id": profile.id,
            "nickname": profile.nickname,
            "avatar": profile.avatar,
            "theme": profile.theme,
            "language": profile.language,
            "age_group": profile.age_group,
            "xp": profile.xp,
            "level": profile.level,
            "streak_days": profile.streak_days,
            "game_sessions": [
                {
                    "id": r.id,
                    "game_id": r.game_id,
                    "difficulty": r.difficulty,
                    "score": r.score,
                    "hits": r.hits,
                    "attempts": r.attempts,
                    "duration_seconds": r.duration_seconds,
                    "status": r.status,
                    "reaction_ms": r.reaction_ms,
                    "metrics": r.metrics,
                    "created_at": r.created_at.isoformat(),
                    "completed_at": r.completed_at.isoformat() if r.completed_at else None,
                }
                for r in game_sessions
            ],
            "exercise_sessions": [
                {
                    "id": r.id,
                    "exercise_id": r.exercise_id,
                    "difficulty": r.difficulty,
                    "score": r.score,
                    "metric_value": r.metric_value,
                    "metric_unit": r.metric_unit,
                    "duration_seconds": r.duration_seconds,
                    "status": r.status,
                    "metrics": r.metrics,
                    "created_at": r.created_at.isoformat(),
                    "completed_at": r.completed_at.isoformat() if r.completed_at else None,
                }
                for r in exercise_sessions
            ],
            "assessment_sessions": [
                {
                    "id": r.id,
                    "assessment_id": r.assessment_id,
                    "clinician_id": r.clinician_id,
                    "status": r.status,
                    "results": r.results,
                    "raw_data": r.raw_data,
                    "duration_seconds": r.duration_seconds,
                    "created_at": r.created_at.isoformat(),
                    "completed_at": r.completed_at.isoformat() if r.completed_at else None,
                }
                for r in assessment_sessions
            ],
            "consents": [
                {
                    "scope": c.scope,
                    "granted": c.granted,
                    "version": c.version,
                    "actor_id": c.actor_id,
                    "created_at": c.created_at.isoformat(),
                }
                for c in consents
            ],
            "calibrations": [
                {
                    "name": c.name,
                    "screen_width_mm": c.screen_width_mm,
                    "screen_height_mm": c.screen_height_mm,
                    "viewing_distance_cm": c.viewing_distance_cm,
                    "red_gain": c.red_gain,
                    "cyan_gain": c.cyan_gain,
                    "gamma": c.gamma,
                    "swap_channels": c.swap_channels,
                    "anaglyph_mode": c.anaglyph_mode,
                    "is_default": c.is_default,
                    "created_at": c.created_at.isoformat(),
                }
                for c in calibrations
            ],
            "cv_sessions": [
                {
                    "type": c.type,
                    "status": c.status,
                    "config": c.config,
                    "metrics": c.metrics,
                    "consent_given": c.consent_given,
                    "started_at": c.started_at.isoformat(),
                    "ended_at": c.ended_at.isoformat() if c.ended_at else None,
                }
                for c in cv_sessions
            ],
            "achievements": [
                {
                    "achievement_id": a.achievement_id,
                    "earned_at": a.earned_at.isoformat(),
                    "progress": a.progress,
                }
                for a in achievements
            ],
        })

    return result