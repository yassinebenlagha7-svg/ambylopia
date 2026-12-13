import secrets
from datetime import timedelta

import redis
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app import ratelimit
from app.config import settings
from app.db import get_db
from app.deps import audit
from app.models import AuthSession, User, now
from app.schemas import Login
from app.security import COOKIE, DUMMY_HASH, current_user, passwords, token_hash

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login")
def login(data: Login, request: Request, response: Response, db: Session = Depends(get_db)):
    if request.headers.get("origin") != settings().allowed_origin:
        raise HTTPException(403, "Origin not allowed")
    try:
        # Per-account limit, complementing the per-IP limit, against distributed guessing.
        attempts = ratelimit.hit(f"login-user:{data.username}")
    except redis.RedisError as exc:
        raise HTTPException(503, "Service temporarily unavailable") from exc
    if attempts > settings().login_user_rate_limit:
        raise HTTPException(429, "Please wait before trying again", {"Retry-After": "60"})
    user = db.scalar(select(User).where(User.username == data.username))
    # Verify against a dummy hash for unknown users so timing does not reveal accounts.
    valid = passwords.verify(data.password, user.password_hash if user else DUMMY_HASH)
    if not user or not valid or not user.enabled:
        raise HTTPException(401, "Incorrect demo username or password")
    raw = secrets.token_urlsafe(48)
    csrf = secrets.token_urlsafe(32)
    old = request.cookies.get(COOKIE)
    if old:
        db.execute(delete(AuthSession).where(AuthSession.token_hash == token_hash(old)))
    db.execute(delete(AuthSession).where(AuthSession.expires_at < now()))
    db.add(
        AuthSession(
            token_hash=token_hash(raw),
            user_id=user.id,
            csrf=csrf,
            expires_at=now() + timedelta(hours=settings().session_hours),
        )
    )
    audit(db, user, "login")
    db.commit()
    response.set_cookie(
        COOKIE,
        raw,
        httponly=True,
        secure=settings().secure_cookies,
        samesite="strict",
        max_age=settings().session_hours * 3600,
        path="/api",
    )
    return {"id": user.id, "username": user.username, "role": user.role, "csrf": csrf}


@router.get("/me")
def me(request: Request, user: User = Depends(current_user)):
    return {
        "id": user.id,
        "username": user.username,
        "role": user.role,
        "csrf": request.state.auth_session.csrf,
    }


@router.post("/logout", status_code=204)
def logout(
    request: Request,
    response: Response,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
) -> None:
    db.delete(request.state.auth_session)
    audit(db, user, "logout")
    db.commit()
    response.delete_cookie(COOKIE, path="/api")
