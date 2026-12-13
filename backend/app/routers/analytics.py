"""Analytics router."""

from uuid import UUID
from collections import Counter
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import GameSession, ExerciseSession, AssessmentSession, Profile, ProfileAchievement, Achievement
from app.schemas import AnalyticsOut
from app.security import current_user, require_role

router = APIRouter(prefix="/analytics", tags=["analytics"])


def profile_or_404(db: Session, profile_id: UUID) -> Profile:
    profile = db.scalar(select(Profile).where(Profile.id == str(profile_id)))
    if not profile:
        raise HTTPException(404, "Profile not found")
    return profile


@router.get("/{profile_id}")
def get_analytics(profile_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    profile = profile_or_404(db, profile_id)

    # Game sessions
    game_sessions = db.scalars(
        select(GameSession)
        .where(GameSession.profile_id == profile.id)
        .order_by(GameSession.created_at.desc())
        .limit(500)
    ).all()
    done_games = [r for r in game_sessions if r.status == "completed"]
    attempts = sum(r.attempts for r in done_games)

    # Exercise sessions
    exercise_sessions = db.scalars(
        select(ExerciseSession)
        .where(ExerciseSession.profile_id == profile.id)
        .order_by(ExerciseSession.created_at.desc())
        .limit(500)
    ).all()
    done_exercises = [r for r in exercise_sessions if r.status == "completed"]

    # Assessment sessions
    assessment_sessions = db.scalars(
        select(AssessmentSession)
        .where(AssessmentSession.profile_id == profile.id)
        .order_by(AssessmentSession.created_at.desc())
        .limit(100)
    ).all()
    done_assessments = [r for r in assessment_sessions if r.status == "completed"]

    # Achievements
    achievements = db.scalars(
        select(ProfileAchievement)
        .where(ProfileAchievement.profile_id == profile.id)
    ).all()
    achievement_ids = {a.achievement_id for a in achievements}
    total_achievements = db.scalar(select(func.count()).select_from(Achievement).where(Achievement.enabled)) or 0

    # Daily activity
    daily = Counter()
    for r in done_games:
        daily[r.created_at.date().isoformat()] += 1
    for r in done_exercises:
        daily[r.created_at.date().isoformat()] += 1

    today = datetime.now(UTC).date()
    streak = 0
    cursor = today if daily[today.isoformat()] else today - timedelta(days=1)
    while daily[cursor.isoformat()]:
        streak += 1
        cursor -= timedelta(days=1)

    # Games played count
    games_played = Counter(r.game_id for r in done_games)
    exercises_completed = Counter(r.exercise_id for r in done_exercises)
    assessments_completed = Counter(r.assessment_id for r in done_assessments)

    # History
    history = [
        {
            "id": r.id,
            "type": "game",
            "game": r.game_id,
            "score": r.score,
            "difficulty": r.difficulty,
            "status": r.status,
            "duration_seconds": r.duration_seconds,
            "created_at": r.created_at.isoformat(),
        }
        for r in game_sessions[:30]
    ] + [
        {
            "id": r.id,
            "type": "exercise",
            "exercise": r.exercise_id,
            "score": r.score,
            "metric_value": r.metric_value,
            "difficulty": r.difficulty,
            "status": r.status,
            "duration_seconds": r.duration_seconds,
            "created_at": r.created_at.isoformat(),
        }
        for r in exercise_sessions[:30]
    ] + [
        {
            "id": r.id,
            "type": "assessment",
            "assessment": r.assessment_id,
            "status": r.status,
            "duration_seconds": r.duration_seconds,
            "created_at": r.created_at.isoformat(),
        }
        for r in assessment_sessions[:30]
    ]
    history.sort(key=lambda x: x["created_at"], reverse=True)

    # Simple recommendation
    from app.schemas import recommend_advanced
    cv_session = db.scalar(
        select(Profile)
        .where(Profile.id == profile.id)
    )
    # Get CV metrics from latest session
    from app.models import CVSession
    cv = db.scalar(
        select(CVSession)
        .where(CVSession.profile_id == profile.id)
        .order_by(CVSession.started_at.desc())
        .limit(1)
    )
    cv_metrics = cv.metrics if cv else {}

    recommendation = recommend_advanced(
        game_results=[{"hits": r.hits, "attempts": r.attempts, "difficulty": r.difficulty, "score": r.score} for r in done_games[:5]],
        exercise_results=[{"metric_value": r.metric_value, "difficulty": r.difficulty} for r in done_exercises[:5]],
        assessment_results=[{"metric_value": r.results.get("metric_value", 0)} for r in done_assessments[:3]],
        cv_metrics=cv_metrics,
        current_difficulty=profile.level,
    )

    return AnalyticsOut(
        sessions=len(done_games) + len(done_exercises) + len(done_assessments),
        minutes=round(sum(r.duration_seconds for r in game_sessions + exercise_sessions + assessment_sessions) / 60, 1),
        accuracy=round(sum(r.hits for r in done_games) / attempts * 100) if attempts else 0,
        streak=streak,
        completion_rate=round(len(done_games) / len(game_sessions) * 100) if game_sessions else 0,
        xp=profile.xp,
        level=profile.level,
        recommendation=recommendation,
        daily=[
            {"date": (today - timedelta(days=i)).isoformat(), "sessions": daily[(today - timedelta(days=i)).isoformat()]}
            for i in reversed(range(14))
        ],
        history=history[:50],
        window="Latest 500 sessions",
        games_played=dict(games_played),
        exercises_completed=dict(exercises_completed),
        assessments_completed=dict(assessments_completed),
        achievements_earned=len(achievement_ids),
        total_achievements=total_achievements,
    )


@router.get("/{profile_id}/achievements")
def get_achievements(profile_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    profile_or_404(db, profile_id)

    earned = db.scalars(
        select(ProfileAchievement)
        .where(ProfileAchievement.profile_id == str(profile_id))
    ).all()
    earned_ids = {a.achievement_id for a in earned}

    all_achievements = db.scalars(
        select(Achievement).where(Achievement.enabled).order_by(Achievement.category, Achievement.name)
    ).all()

    return [
        {
            "id": a.id,
            "name": a.name,
            "description": a.description,
            "category": a.category,
            "icon": a.icon,
            "color": a.color,
            "criteria": a.criteria,
            "xp_reward": a.xp_reward,
            "rarity": a.rarity,
            "earned": a.id in earned_ids,
            "earned_at": next((ea.earned_at for ea in earned if ea.achievement_id == a.id), None),
            "progress": next((ea.progress for ea in earned if ea.achievement_id == a.id), {}),
        }
        for a in all_achievements
    ]


@router.get("/{profile_id}/progress")
def get_progress(profile_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Get detailed progress over time for charts."""
    require_role(user, "parent", "child", "clinician")
    profile_or_404(db, profile_id)

    # Last 30 days of data
    from datetime import UTC, datetime, timedelta
    cutoff = datetime.now(UTC) - timedelta(days=30)

    game_data = db.scalars(
        select(GameSession)
        .where(GameSession.profile_id == str(profile_id), GameSession.created_at >= cutoff, GameSession.status == "completed")
        .order_by(GameSession.created_at)
    ).all()

    exercise_data = db.scalars(
        select(ExerciseSession)
        .where(ExerciseSession.profile_id == str(profile_id), ExerciseSession.created_at >= cutoff, ExerciseSession.status == "completed")
        .order_by(ExerciseSession.created_at)
    ).all()

    # Group by day
    daily_stats = {}
    for r in game_data:
        day = r.created_at.date().isoformat()
        if day not in daily_stats:
            daily_stats[day] = {"games": 0, "exercises": 0, "minutes": 0, "accuracy_sum": 0, "accuracy_count": 0}
        daily_stats[day]["games"] += 1
        daily_stats[day]["minutes"] += r.duration_seconds / 60
        if r.attempts > 0:
            daily_stats[day]["accuracy_sum"] += r.hits / r.attempts
            daily_stats[day]["accuracy_count"] += 1

    for r in exercise_data:
        day = r.created_at.date().isoformat()
        if day not in daily_stats:
            daily_stats[day] = {"games": 0, "exercises": 0, "minutes": 0, "accuracy_sum": 0, "accuracy_count": 0}
        daily_stats[day]["exercises"] += 1
        daily_stats[day]["minutes"] += r.duration_seconds / 60

    # Fill missing days
    result = []
    for i in range(30):
        day = (datetime.now(UTC).date() - timedelta(days=i)).isoformat()
        stats = daily_stats.get(day, {"games": 0, "exercises": 0, "minutes": 0, "accuracy_sum": 0, "accuracy_count": 0})
        result.append({
            "date": day,
            "games": stats["games"],
            "exercises": stats["exercises"],
            "minutes": round(stats["minutes"], 1),
            "accuracy": round(stats["accuracy_sum"] / stats["accuracy_count"] * 100) if stats["accuracy_count"] else 0,
        })
    result.reverse()

    return {"daily": result}