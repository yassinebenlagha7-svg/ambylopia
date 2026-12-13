"""Authentication router."""

import secrets
from datetime import UTC, datetime, timedelta

import redis
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import delete, select
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.config import settings
from app.db import get_db
from app.models import AuthSession, User
from app.schemas import Login, UserOut
from app.security import DUMMY_HASH, current_user, passwords, token_hash

router = APIRouter(prefix="/auth", tags=["auth"])

cache = redis.Redis.from_url(settings().redis_url, decode_responses=True, socket_timeout=2)
LIMIT_SCRIPT = """
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return n
"""


@router.post("/login")
def login(data: Login, request: Request, response: Response, db: Session = Depends(get_db)):
    if request.headers.get("origin") != settings().allowed_origin:
        raise HTTPException(403, "Origin not allowed")

    # Rate limiting
    peer = request.client.host if request.client else "unknown"
    key = f"limit:login:{peer}"
    try:
        count = run_in_threadpool(cache.eval, LIMIT_SCRIPT, 1, key, 60)
        if int(count) > settings().login_rate_limit:
            raise HTTPException(429, "Please wait before trying again", headers={"Retry-After": "60"})
    except redis.RedisError:
        raise HTTPException(503, "Service temporarily unavailable")

    user = db.scalar(select(User).where(User.username == data.username))
    valid = passwords.verify(data.password, user.password_hash if user else DUMMY_HASH)
    if not user or not valid or not user.enabled:
        raise HTTPException(401, "Incorrect username or password")

    raw = secrets.token_urlsafe(48)
    csrf = secrets.token_urlsafe(32)
    old = request.cookies.get("ambly_session")
    if old:
        db.execute(delete(AuthSession).where(AuthSession.token_hash == token_hash(old)))
    db.execute(delete(AuthSession).where(AuthSession.expires_at < datetime.now(UTC)))

    device_info = {
        "user_agent": request.headers.get("user-agent"),
        "ip": peer,
    }

    db.add(
        AuthSession(
            token_hash=token_hash(raw),
            user_id=user.id,
            csrf=csrf,
            device_info=device_info,
            ip_address=peer,
            user_agent=request.headers.get("user-agent"),
            expires_at=datetime.now(UTC) + timedelta(hours=settings().session_hours),
        )
    )
    user.last_login = datetime.now(UTC)
    db.commit()

    response.set_cookie(
        "ambly_session",
        raw,
        httponly=True,
        secure=settings().secure_cookies,
        samesite="strict",
        max_age=settings().session_hours * 3600,
        path="/api",
    )
    return UserOut(
        id=user.id,
        username=user.username,
        role=user.role,
        email=user.email,
        mfa_enabled=user.mfa_enabled,
        last_login=user.last_login,
        created_at=user.created_at,
        csrf=csrf,
    )


@router.get("/me")
def me(request: Request, user: User = Depends(current_user)):
    session = request.state.auth_session
    return UserOut(
        id=user.id,
        username=user.username,
        role=user.role,
        email=user.email,
        mfa_enabled=user.mfa_enabled,
        last_login=user.last_login,
        created_at=user.created_at,
        csrf=session.csrf,
    )


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.delete(request.state.auth_session)
    db.commit()
    response.delete_cookie("ambly_session", path="/api")