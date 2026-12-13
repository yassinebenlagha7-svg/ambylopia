import hashlib
import secrets
from datetime import UTC, datetime

from fastapi import Depends, HTTPException, Request
from pwdlib import PasswordHash
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db, set_identity
from app.models import AuthSession, User

COOKIE = "ambly_session"
passwords = PasswordHash.recommended()
DUMMY_HASH = passwords.hash(secrets.token_urlsafe(24))


def token_hash(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    raw = request.cookies.get(COOKIE, "")
    session = db.get(AuthSession, token_hash(raw)) if raw else None
    if not session or session.expires_at <= datetime.now(UTC):
        raise HTTPException(401, "Sign in to continue")
    user = db.get(User, session.user_id)
    if not user or not user.enabled:
        raise HTTPException(401, "Account unavailable")
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        if not secrets.compare_digest(request.headers.get("X-CSRF-Token", ""), session.csrf):
            raise HTTPException(403, "Invalid CSRF token")
        if request.headers.get("origin") != settings().allowed_origin:
            raise HTTPException(403, "Origin not allowed")
    set_identity(db, user.id)
    request.state.auth_session = session
    return user


def require_role(user: User, *roles: str) -> None:
    if user.role not in roles:
        raise HTTPException(403, "Your role cannot perform this action")
