"""Games router."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Consent, Game, GameSession, Profile
from app.schemas import FinishGameInput, GameOut, GameSessionOut, StartGameInput
from app.security import current_user, require_role

router = APIRouter(prefix="/games", tags=["games"])


@router.get("")
def list_games(user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    games = db.scalars(select(Game).where(Game.enabled).order_by(Game.category, Game.name)).all()
    return [
        GameOut(
            id=g.id,
            name=g.name,
            tag=g.tag,
            description=g.description,
            category=g.category,
            icon=g.icon,
            color=g.color,
            version=g.version,
            min_difficulty=g.min_difficulty,
            max_difficulty=g.max_difficulty,
            default_duration=g.default_duration,
            config_schema=g.config_schema,
            enabled=g.enabled,
            requires_consent=g.requires_consent,
        )
        for g in games
    ]


@router.get("/{game_id}")
def get_game(game_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    game = db.get(Game, game_id)
    if not game or not game.enabled:
        raise HTTPException(404, "Game not found")
    return GameOut(
        id=game.id,
        name=game.name,
        tag=game.tag,
        description=game.description,
        category=game.category,
        icon=game.icon,
        color=game.color,
        version=game.version,
        min_difficulty=game.min_difficulty,
        max_difficulty=game.max_difficulty,
        default_duration=game.default_duration,
        config_schema=game.config_schema,
        enabled=game.enabled,
        requires_consent=game.requires_consent,
    )


def consent_granted(db: Session, profile_id: str) -> bool:
    consent = db.scalar(
        select(Consent)
        .where(Consent.profile_id == profile_id, Consent.scope == "gameplay")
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
def start_game_session(
    profile_id: UUID,
    data: StartGameInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    require_role(user, "parent", "child")
    profile = profile_or_404(db, profile_id, lock=True)
    if not consent_granted(db, profile.id):
        raise HTTPException(403, "A parent must grant demo consent before play")

    game = db.get(Game, data.game_id)
    if not game or not game.enabled:
        raise HTTPException(404, "Game not found")
    if data.difficulty < game.min_difficulty or data.difficulty > game.max_difficulty:
        raise HTTPException(422, f"Difficulty must be between {game.min_difficulty} and {game.max_difficulty}")

    session = GameSession(
        tenant_id=profile.tenant_id,
        profile_id=profile.id,
        game_id=game.id,
        difficulty=data.difficulty,
        calibration_id=data.calibration_id,
    )
    db.add(session)
    db.flush()
    session_id = session.id
    db.commit()
    return {"id": session_id}


@router.post("/sessions/{session_id}/finish")
def finish_game_session(
    session_id: UUID,
    data: FinishGameInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    require_role(user, "parent", "child")
    session = db.get(GameSession, str(session_id))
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
    session.score = data.hits * 10 * session.difficulty
    session.status = data.status
    session.completed_at = datetime.now(UTC) if data.status == "completed" else None
    db.commit()
    return {"score": session.score, "status": data.status}


@router.get("/sessions/{session_id}")
def get_game_session(session_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    session = db.get(GameSession, str(session_id))
    if not session:
        raise HTTPException(404, "Session not found")
    profile_or_404(db, UUID(session.profile_id))
    return GameSessionOut(
        id=session.id,
        game_id=session.game_id,
        difficulty=session.difficulty,
        score=session.score,
        hits=session.hits,
        attempts=session.attempts,
        duration_seconds=session.duration_seconds,
        status=session.status,
        reaction_ms=session.reaction_ms,
        metrics=session.metrics,
        created_at=session.created_at,
        completed_at=session.completed_at,
    )