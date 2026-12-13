"""Subscription router."""

from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Membership, Subscription
from app.schemas import PlanInput, SubscriptionOut
from app.security import current_user, require_role

router = APIRouter(prefix="/subscription", tags=["subscription"])


def parent_tenant(db: Session, user) -> str:
    require_role(user, "parent")
    tenant = db.scalar(select(Membership.tenant_id).where(Membership.user_id == user.id))
    if not tenant:
        raise HTTPException(403, "No family membership")
    return tenant


@router.get("")
def get_subscription(user: User = Depends(current_user), db: Session = Depends(get_db)):
    tenant = parent_tenant(db, user)
    sub = db.get(Subscription, tenant)
    if not sub:
        return SubscriptionOut(
            plan="basic",
            status="active",
            simulated=True,
            billing_cycle="monthly",
            price_cents=999,
            currency="USD",
            entitlements={"games": True, "exercises": True, "assessments": False, "ai_engine": False},
            updated_at=datetime.now(UTC),
        )
    return SubscriptionOut(
        plan=sub.plan,
        status=sub.status,
        simulated=sub.simulated,
        trial_ends_at=sub.trial_ends_at,
        billing_cycle=sub.billing_cycle,
        price_cents=sub.price_cents,
        currency=sub.currency,
        entitlements=sub.entitlements,
        updated_at=sub.updated_at,
    )


@router.post("")
def change_plan(data: PlanInput, user: User = Depends(current_user), db: Session = Depends(get_db)):
    tenant = parent_tenant(db, user)
    if not data.simulate_success:
        raise HTTPException(402, "Simulated payment declined. No money was charged.")

    plan_prices = {
        "basic": 999,
        "premium": 1999,
        "clinic": 4900,
        "enterprise": 9900,
    }
    plan_entitlements = {
        "basic": {"games": True, "exercises": True, "assessments": False, "ai_engine": False, "research": False},
        "premium": {"games": True, "exercises": True, "assessments": True, "ai_engine": True, "research": False},
        "clinic": {"games": True, "exercises": True, "assessments": True, "ai_engine": True, "research": True, "multi_family": True},
        "enterprise": {"games": True, "exercises": True, "assessments": True, "ai_engine": True, "research": True, "multi_family": True, "custom_branding": True, "sso": True},
    }

    sub = db.get(Subscription, tenant)
    if sub:
        sub.plan = data.plan
        sub.status = "active"
        sub.price_cents = plan_prices.get(data.plan, 0)
        sub.entitlements = plan_entitlements.get(data.plan, {})
        sub.billing_cycle = data.billing_cycle
        sub.updated_at = datetime.now(UTC)
    else:
        sub = Subscription(
            tenant_id=tenant,
            plan=data.plan,
            status="active",
            price_cents=plan_prices.get(data.plan, 0),
            entitlements=plan_entitlements.get(data.plan, {}),
            billing_cycle=data.billing_cycle,
        )
        db.add(sub)
    db.commit()
    return SubscriptionOut(
        plan=sub.plan,
        status=sub.status,
        simulated=sub.simulated,
        trial_ends_at=sub.trial_ends_at,
        billing_cycle=sub.billing_cycle,
        price_cents=sub.price_cents,
        currency=sub.currency,
        entitlements=sub.entitlements,
        updated_at=sub.updated_at,
    )


@router.delete("", status_code=204)
def cancel_plan(user: User = Depends(current_user), db: Session = Depends(get_db)):
    tenant = parent_tenant(db, user)
    sub = db.get(Subscription, tenant)
    if sub:
        sub.status = "cancelled"
        sub.updated_at = datetime.now(UTC)
    db.commit()