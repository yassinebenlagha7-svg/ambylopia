from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db
from app.ratelimit import cache

router = APIRouter(tags=["health"])


@router.get("/api/health")
def health() -> dict[str, str]:
    """Liveness: the process is up. Does not touch dependencies."""
    return {"status": "ok", "mode": "synthetic-demonstrator"}


@router.get("/api/ready")
def ready(db: Session = Depends(get_db)) -> dict[str, str]:
    """Readiness: PostgreSQL and Redis are reachable."""
    try:
        db.execute(text("SELECT 1"))
        cache.ping()
    except Exception as exc:
        raise HTTPException(503, "Dependencies unavailable") from exc
    return {"status": "ready"}
