"""Family-level endpoints: simulated plans and the parent's data export."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import audit, parent_tenant, settings_payload
from app.models import Profile, Subscription, TrainingSettings, User, now
from app.routers.profiles import profile_analytics
from app.schemas import PlanInput
from app.security import current_user

router = APIRouter(prefix="/api", tags=["family"])


@router.get("/subscription")
def subscription(user: User = Depends(current_user), db: Session = Depends(get_db)):
    tenant = parent_tenant(db, user)
    sub = db.get(Subscription, tenant)
    return {
        "plan": sub.plan if sub else "basic",
        "status": sub.status if sub else "active",
        "simulated": True,
    }


@router.post("/subscription")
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


@router.delete("/subscription", status_code=204)
def cancel_plan(user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    tenant = parent_tenant(db, user)
    sub = db.get(Subscription, tenant)
    if sub:
        sub.status = "cancelled"
    audit(db, user, "subscription_cancelled")
    db.commit()


@router.get("/export")
def export(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Everything stored about the family's profiles (data portability)."""
    parent_tenant(db, user)
    profiles = db.scalars(select(Profile).order_by(Profile.created_at)).all()
    audit(db, user, "data_exported")
    payload = {
        "synthetic_only": True,
        "exported_at": now().isoformat(),
        "profiles": [
            {
                "id": p.id,
                "nickname": p.nickname,
                "settings": settings_payload(s) if (s := db.get(TrainingSettings, p.id)) else None,
                "analytics": profile_analytics(db, p),
            }
            for p in profiles
        ],
    }
    db.commit()
    return payload
