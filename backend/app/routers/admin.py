from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import AuditEvent, AuthSession, User, now
from app.security import current_user, require_role

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/overview")
def overview(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Operational overview. Administrators see no child profiles or play data (RLS)."""
    require_role(user, "admin")
    events = db.scalars(select(AuditEvent).order_by(AuditEvent.created_at.desc()).limit(50)).all()
    since = now().replace(hour=0, minute=0, second=0, microsecond=0)
    actions = db.execute(
        select(AuditEvent.action, func.count())
        .where(AuditEvent.created_at >= since)
        .group_by(AuditEvent.action)
    ).all()
    return {
        "accounts": db.scalar(select(func.count()).select_from(User)),
        "active_sessions": db.scalar(
            select(func.count()).select_from(AuthSession).where(AuthSession.expires_at > now())
        ),
        "today": {action: count for action, count in actions},
        "events": [{"action": e.action, "created_at": e.created_at.isoformat()} for e in events],
        "mode": "Synthetic profiles only; no medical claims",
    }
