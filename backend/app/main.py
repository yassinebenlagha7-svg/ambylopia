import json
import logging
import secrets
import time
from collections import Counter
from datetime import timedelta
from uuid import UUID

import redis
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy import delete, func, select, text
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.config import settings
from app.db import get_db
from app.models import (
    AuditEvent,
    AuthSession,
    Consent,
    GameSession,
    Membership,
    Profile,
    Subscription,
    User,
    now,
)
from app.schemas import (
    ConsentInput,
    FinishInput,
    Login,
    PlanInput,
    ProfileInput,
    StartInput,
    recommend,
)
from app.security import DUMMY_HASH, current_user, passwords, require_role, token_hash

app = FastAPI(
    title="AmblyPlay Demonstrator API",
    version="0.1.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)
cache = redis.Redis.from_url(settings().redis_url, decode_responses=True, socket_timeout=2)
logger = logging.getLogger("amblyplay")
logging.basicConfig(level=logging.INFO, format="%(message)s")
LIMIT_SCRIPT = """
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return n
"""


@app.middleware("http")
async def guard(request: Request, call_next):
    started = time.perf_counter()
    request_id = secrets.token_hex(8)
    if (
        request.headers.get("content-length", "0").isdigit()
        and int(request.headers.get("content-length", "0")) > 16384
    ):
        return JSONResponse({"detail": "Request too large"}, status_code=413)
    if request.url.path not in {"/api/health", "/api/ready"}:
        peer = request.client.host if request.client else "unknown"
        login = request.url.path == "/api/auth/login"
        key = f"limit:{'login' if login else 'api'}:{peer}"
        try:
            count = await run_in_threadpool(cache.eval, LIMIT_SCRIPT, 1, key, 60)
            limit = settings().login_rate_limit if login else settings().rate_limit
            if not isinstance(count, (int, str, bytes)):
                raise redis.RedisError("Invalid limiter response")
            if int(count) > limit:
                return JSONResponse(
                    {"detail": "Please wait before trying again"},
                    status_code=429,
                    headers={"Retry-After": "60"},
                )
        except redis.RedisError:
            return JSONResponse({"detail": "Service temporarily unavailable"}, status_code=503)
    try:
        response = await call_next(request)
    except Exception:
        logger.exception(json.dumps({"request_id": request_id, "event": "request_failed"}))
        response = JSONResponse(
            {"detail": "Unexpected server error", "request_id": request_id}, status_code=500
        )
    response.headers.update(
        {
            "X-Request-ID": request_id,
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
        }
    )
    logger.info(
        json.dumps(
            {
                "request_id": request_id,
                "method": request.method,
                "status": response.status_code,
                "duration_ms": round((time.perf_counter() - started) * 1000, 2),
            }
        )
    )
    return response


def audit(db: Session, user: User, action: str, **detail) -> None:
    db.add(AuditEvent(actor_id=user.id, action=action, detail=detail))


def profile_or_404(db: Session, profile_id: UUID, lock: bool = False) -> Profile:
    if lock:
        db.execute(
            text("SELECT pg_advisory_xact_lock(hashtextextended(:profile, 0))"),
            {"profile": str(profile_id)},
        )
    profile = db.scalar(select(Profile).where(Profile.id == str(profile_id)))
    if not profile:
        raise HTTPException(404, "Profile not found")
    return profile


def consent_granted(db: Session, profile_id: str) -> bool:
    consent = db.scalar(
        select(Consent)
        .where(Consent.profile_id == profile_id)
        .order_by(Consent.created_at.desc(), Consent.id.desc())
        .limit(1)
    )
    return bool(consent and consent.granted)


def parent_tenant(db: Session, user: User) -> str:
    require_role(user, "parent")
    tenant = db.scalar(select(Membership.tenant_id).where(Membership.user_id == user.id))
    if not tenant:
        raise HTTPException(403, "No family membership")
    return tenant


@app.get("/api/health")
def health():
    return {"status": "ok", "mode": "synthetic-demonstrator"}


@app.get("/api/ready")
def ready(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        cache.ping()
    except Exception as exc:
        raise HTTPException(503, "Dependencies unavailable") from exc
    return {"status": "ready"}


@app.post("/api/auth/login")
def login(data: Login, request: Request, response: Response, db: Session = Depends(get_db)):
    if request.headers.get("origin") != settings().allowed_origin:
        raise HTTPException(403, "Origin not allowed")
    user = db.scalar(select(User).where(User.username == data.username))
    valid = passwords.verify(data.password, user.password_hash if user else DUMMY_HASH)
    if not user or not valid or not user.enabled:
        raise HTTPException(401, "Incorrect demo username or password")
    raw = secrets.token_urlsafe(48)
    csrf = secrets.token_urlsafe(32)
    old = request.cookies.get("ambly_session")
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
        "ambly_session",
        raw,
        httponly=True,
        secure=settings().secure_cookies,
        samesite="strict",
        max_age=settings().session_hours * 3600,
        path="/api",
    )
    return {"id": user.id, "username": user.username, "role": user.role, "csrf": csrf}


@app.get("/api/auth/me")
def me(request: Request, user: User = Depends(current_user)):
    return {
        "id": user.id,
        "username": user.username,
        "role": user.role,
        "csrf": request.state.auth_session.csrf,
    }


@app.post("/api/auth/logout", status_code=204)
def logout(
    request: Request,
    response: Response,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    db.delete(request.state.auth_session)
    audit(db, user, "logout")
    db.commit()
    response.delete_cookie("ambly_session", path="/api")


@app.get("/api/profiles")
def profiles(user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    rows = db.scalars(select(Profile).order_by(Profile.created_at)).all()
    return [
        {
            "id": p.id,
            "nickname": p.nickname,
            "avatar": p.avatar,
            "consent": consent_granted(db, p.id),
        }
        for p in rows
    ]


@app.post("/api/profiles", status_code=201)
def create_profile(
    data: ProfileInput, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    tenant = parent_tenant(db, user)
    count = (
        db.scalar(select(func.count()).select_from(Profile).where(Profile.tenant_id == tenant)) or 0
    )
    if count >= 5:
        raise HTTPException(409, "Demo supports up to five synthetic profiles")
    profile = Profile(tenant_id=tenant, nickname=data.nickname, avatar=data.avatar)
    db.add(profile)
    db.flush()
    audit(db, user, "profile_created", profile_id=profile.id)
    db.commit()
    return {
        "id": profile.id,
        "nickname": profile.nickname,
        "avatar": profile.avatar,
        "consent": False,
    }


@app.post("/api/profiles/{profile_id}/consent")
def consent(
    profile_id: UUID,
    data: ConsentInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    require_role(user, "parent")
    profile = profile_or_404(db, profile_id, lock=True)
    db.add(
        Consent(
            tenant_id=profile.tenant_id,
            profile_id=profile.id,
            granted=data.granted,
            actor_id=user.id,
        )
    )
    audit(db, user, "consent_granted" if data.granted else "consent_revoked", profile_id=profile.id)
    db.commit()
    return {"granted": data.granted, "version": "demo-2026-12"}


@app.get("/api/profiles/{profile_id}/analytics")
def analytics(profile_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    profile = profile_or_404(db, profile_id)
    rows = db.scalars(
        select(GameSession)
        .where(GameSession.profile_id == profile.id)
        .order_by(GameSession.created_at.desc())
        .limit(500)
    ).all()
    done = [r for r in rows if r.status == "completed"]
    attempts = sum(r.attempts for r in done)
    daily = Counter(r.created_at.date().isoformat() for r in done)
    today = now().date()
    streak = 0
    cursor = today if daily[today.isoformat()] else today - timedelta(days=1)
    while daily[cursor.isoformat()]:
        streak += 1
        cursor -= timedelta(days=1)
    return {
        "sessions": len(done),
        "minutes": round(sum(r.duration_seconds for r in rows) / 60, 1),
        "accuracy": round(sum(r.hits for r in done) / attempts * 100) if attempts else 0,
        "streak": streak,
        "completion_rate": round(len(done) / len(rows) * 100) if rows else 0,
        "recommendation": recommend([(r.hits, r.attempts, r.difficulty) for r in done]),
        "daily": [
            {
                "date": (today - timedelta(days=i)).isoformat(),
                "sessions": daily[(today - timedelta(days=i)).isoformat()],
            }
            for i in reversed(range(7))
        ],
        "history": [
            {
                "id": r.id,
                "game": r.game,
                "score": r.score,
                "difficulty": r.difficulty,
                "status": r.status,
                "duration_seconds": r.duration_seconds,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows[:30]
        ],
        "window": "Latest 500 sessions",
    }


@app.post("/api/profiles/{profile_id}/sessions", status_code=201)
def start_session(
    profile_id: UUID,
    data: StartInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    require_role(user, "parent", "child")
    profile = profile_or_404(db, profile_id, lock=True)
    if not consent_granted(db, profile.id):
        raise HTTPException(403, "A parent must grant demo consent before play")
    session = GameSession(
        tenant_id=profile.tenant_id,
        profile_id=profile.id,
        game=data.game,
        difficulty=data.difficulty,
    )
    db.add(session)
    db.flush()
    session_id = session.id
    db.commit()
    return {"id": session_id}


@app.post("/api/sessions/{session_id}/finish")
def finish(
    session_id: UUID,
    data: FinishInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    require_role(user, "parent", "child")
    session = db.scalar(select(GameSession).where(GameSession.id == str(session_id)))
    if not session:
        raise HTTPException(404, "Session not found")
    profile_or_404(db, UUID(session.profile_id), lock=True)
    db.refresh(session)
    if session.status != "started":
        if all(getattr(session, field) == value for field, value in data.model_dump().items()):
            return {"score": session.score, "status": session.status}
        raise HTTPException(409, "Session already finalized with different results")
    if not consent_granted(db, session.profile_id):
        raise HTTPException(403, "Consent was revoked; results cannot be stored")
    elapsed = (now() - session.created_at).total_seconds()
    if data.duration_seconds > elapsed + 5:
        raise HTTPException(422, "Duration exceeds elapsed session time")
    for field, value in data.model_dump().items():
        setattr(session, field, value)
    session.score = data.hits * 10 * session.difficulty
    audit(db, user, "session_finished", session_id=session.id)
    score = session.score
    db.commit()
    return {"score": score, "status": data.status}


@app.get("/api/subscription")
def subscription(user: User = Depends(current_user), db: Session = Depends(get_db)):
    tenant = parent_tenant(db, user)
    sub = db.get(Subscription, tenant)
    return {
        "plan": sub.plan if sub else "basic",
        "status": sub.status if sub else "active",
        "simulated": True,
    }


@app.post("/api/subscription")
def change_plan(data: PlanInput, user: User = Depends(current_user), db: Session = Depends(get_db)):
    tenant = parent_tenant(db, user)
    if not data.simulate_success:
        raise HTTPException(402, "Simulated payment declined. No money was charged.")
    sub = db.get(Subscription, tenant)
    if sub:
        sub.plan, sub.status, sub.updated_at = data.plan, "active", now()
    else:
        db.add(Subscription(tenant_id=tenant, plan=data.plan))
    audit(db, user, "simulated_plan_changed", plan=data.plan)
    db.commit()
    return {"plan": data.plan, "status": "active", "simulated": True}


@app.delete("/api/subscription", status_code=204)
def cancel_plan(user: User = Depends(current_user), db: Session = Depends(get_db)):
    tenant = parent_tenant(db, user)
    sub = db.get(Subscription, tenant)
    if sub:
        sub.status = "cancelled"
    audit(db, user, "subscription_cancelled")
    db.commit()


@app.get("/api/export")
def export(user: User = Depends(current_user), db: Session = Depends(get_db)):
    parent_tenant(db, user)
    rows = db.scalars(select(Profile)).all()
    return {
        "synthetic_only": True,
        "profiles": [
            {"id": p.id, "nickname": p.nickname, "analytics": analytics(UUID(p.id), user, db)}
            for p in rows
        ],
    }


@app.delete("/api/profiles/{profile_id}", status_code=204)
def erase(profile_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent")
    profile = profile_or_404(db, profile_id, lock=True)
    linked = db.scalars(select(User).where(User.profile_id == profile.id)).all()
    for account in linked:
        account.enabled = False
        db.execute(delete(AuthSession).where(AuthSession.user_id == account.id))
    db.execute(delete(GameSession).where(GameSession.profile_id == profile.id))
    db.execute(delete(Consent).where(Consent.profile_id == profile.id))
    db.delete(profile)
    audit(db, user, "profile_erased")
    db.commit()


@app.get("/api/admin/overview")
def admin(user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "admin")
    events = db.scalars(select(AuditEvent).order_by(AuditEvent.created_at.desc()).limit(50)).all()
    return {
        "accounts": db.scalar(select(func.count()).select_from(User)),
        "active_sessions": db.scalar(
            select(func.count()).select_from(AuthSession).where(AuthSession.expires_at > now())
        ),
        "events": [{"action": e.action, "created_at": e.created_at.isoformat()} for e in events],
        "mode": "Synthetic profiles only; no medical claims",
    }
