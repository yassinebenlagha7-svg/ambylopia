"""Health and readiness router."""

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db

router = APIRouter(prefix="", tags=["health"])


@router.get("/api/health")
def health():
    return {"status": "ok", "mode": "synthetic-demonstrator", "version": "2.0.0"}


@router.get("/api/ready")
def ready(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        # Check Redis
        import redis
        cache = redis.Redis.from_url(settings().redis_url, decode_responses=True, socket_timeout=2)
        cache.ping()
    except Exception as exc:
        from fastapi import HTTPException
        raise HTTPException(503, "Dependencies unavailable") from exc
    return {"status": "ready"}