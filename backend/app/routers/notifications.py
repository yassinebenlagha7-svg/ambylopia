"""Notifications router."""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Notification, User
from app.schemas import NotificationOut
from app.security import current_user

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("")
def list_notifications(
    unread_only: bool = False,
    limit: int = 50,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    query = select(Notification).where(Notification.user_id == user.id).order_by(Notification.created_at.desc()).limit(limit)
    if unread_only:
        query = query.where(Notification.read == False)
    notifications = db.scalars(query).all()
    return [
        NotificationOut(
            id=n.id,
            type=n.type,
            title=n.title,
            message=n.message,
            data=n.data,
            read=n.read,
            read_at=n.read_at,
            created_at=n.created_at,
        )
        for n in notifications
    ]


@router.post("/{notification_id}/read")
def mark_read(notification_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)):
    notification = db.get(Notification, str(notification_id))
    if not notification or notification.user_id != user.id:
        raise HTTPException(404, "Notification not found")
    from datetime import UTC, datetime
    notification.read = True
    notification.read_at = datetime.now(UTC)
    db.commit()
    return {"read": True}


@router.post("/read-all")
def mark_all_read(user: User = Depends(current_user), db: Session = Depends(get_db)):
    from datetime import UTC, datetime
    db.execute(
        update(Notification)
        .where(Notification.user_id == user.id, Notification.read == False)
        .values(read=True, read_at=datetime.now(UTC))
    )
    db.commit()
    return {"read": True}


@router.get("/unread-count")
def unread_count(user: User = Depends(current_user), db: Session = Depends(get_db)):
    from sqlalchemy import func
    count = db.scalar(
        select(func.count()).select_from(Notification).where(Notification.user_id == user.id, Notification.read == False)
    ) or 0
    return {"count": count}