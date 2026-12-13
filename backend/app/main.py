"""AmblyPlay 2.0 API - Main application entry point."""

import json
import logging
import secrets
import time
from collections import Counter
from datetime import UTC, datetime, timedelta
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
from app.routers import (
    admin,
    adaptation,
    analytics,
    assessments,
    auth,
    calibrations,
    cv,
    export,
    exercises,
    games,
    health,
    notifications,
    profiles,
    research,
    subscription,
)
from app.schemas import ConsentInput, FinishGameInput, Login, PlanInput, ProfileInput, StartGameInput, recommend
from app.security import DUMMY_HASH, current_user, passwords, require_role, token_hash

app = FastAPI(
    title="AmblyPlay 2.0 API",
    version="2.0.0",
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


# Include routers
app.include_router(health.router)
app.include_router(auth.router)
app.include_router(profiles.router)
app.include_router(games.router)
app.include_router(exercises.router)
app.include_router(assessments.router)
app.include_router(calibrations.router)
app.include_router(cv.router)
app.include_router(adaptation.router)
app.include_router(analytics.router)
app.include_router(subscription.router)
app.include_router(admin.router)
app.include_router(research.router)
app.include_router(export.router)
app.include_router(notifications.router)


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


def consent_granted(db: Session, profile_id: str, scope: str = "gameplay") -> bool:
    consent = db.scalar(
        select(Consent)
        .where(Consent.profile_id == profile_id, Consent.scope == scope)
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