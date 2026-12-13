import secrets
from datetime import timedelta

import redis
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import delete, select, text
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.orm import Session

from app import ratelimit
from app.config import settings
from app.db import get_db
from app.deps import audit
from app.models import AuthSession, User, now
from app.schemas import DeleteAccount, Login, Register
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
        raise HTTPException(401, "Incorrect username or password")
    audit(db, user, "login")
    return start_session(db, user, request, response)


def start_session(db: Session, user: User, request: Request, response: Response) -> dict:
    """Create a server-side session for ``user``, set the cookie and commit."""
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


@router.get("/config")
def auth_config():
    """Public, non-sensitive switches the sign-in page needs before authentication."""
    return {
        "registration": settings().allow_registration,
        "privacy_version": settings().privacy_version,
    }


@router.post("/register", status_code=201)
def register(data: Register, request: Request, response: Response, db: Session = Depends(get_db)):
    if request.headers.get("origin") != settings().allowed_origin:
        raise HTTPException(403, "Origin not allowed")
    if not settings().allow_registration:
        raise HTTPException(403, "Registration is closed")
    if data.username.startswith("demo-"):
        raise HTTPException(422, "Usernames starting with demo- are reserved")
    if data.privacy_version != settings().privacy_version:
        raise HTTPException(409, "The privacy notice changed; please read it again")
    try:
        user_id = db.scalar(
            text("SELECT register_parent(:u, :h, :v)"),
            {"u": data.username, "h": passwords.hash(data.password), "v": data.privacy_version},
        )
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, "That username is taken") from exc
    user = db.get(User, user_id)
    if user is None:  # pragma: no cover - the function always returns the new id
        raise HTTPException(500, "Registration failed")
    audit(db, user, "registered", privacy_version=data.privacy_version)
    return start_session(db, user, request, response)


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


@router.post("/delete-account", status_code=204)
def delete_account(
    data: DeleteAccount,
    response: Response,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
) -> None:
    """Delete the signed-in parent's account. Profiles must be erased first."""
    if user.role != "parent":
        raise HTTPException(403, "Only parent accounts can be deleted here")
    if user.username.startswith("demo-"):
        raise HTTPException(403, "Demo accounts cannot be deleted")
    if not passwords.verify(data.password, user.password_hash):
        raise HTTPException(401, "Incorrect password")
    audit(db, user, "account_deleted")
    try:
        db.execute(text("SELECT delete_own_account()"))
    except DBAPIError as exc:
        db.rollback()
        raise HTTPException(409, "Erase every profile before deleting the account") from exc
    db.commit()
    response.delete_cookie(COOKIE, path="/api")
