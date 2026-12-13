"""Idempotent synthetic-only seed; run with migration credentials."""

import os

from pwdlib import PasswordHash
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.models import Membership, Profile, Subscription, User, new_id


def seed():
    password = os.environ.get("DEMO_PASSWORD", "")
    if len(password) < 16:
        raise RuntimeError("DEMO_PASSWORD must contain at least 16 characters")
    engine = create_engine(os.environ["MIGRATION_DATABASE_URL"])
    with Session(engine) as db:
        if db.scalar(select(User).where(User.username == "demo-parent")):
            print("Synthetic demo accounts already exist")
            return
        family, other_family = new_id(), new_id()
        profile = Profile(tenant_id=family, nickname="Nova Fox", avatar="fox")
        second = Profile(tenant_id=other_family, nickname="Luna Owl", avatar="owl")
        db.add_all([profile, second])
        db.flush()
        hashed = PasswordHash.recommended().hash(password)
        for name, role, tenant, child_id in [
            ("demo-parent", "parent", family, None),
            ("demo-child", "child", family, profile.id),
            ("demo-clinician", "clinician", family, None),
            ("demo-admin", "admin", None, None),
            ("demo-other-parent", "parent", other_family, None),
        ]:
            user = User(username=name, role=role, password_hash=hashed, profile_id=child_id)
            db.add(user)
            db.flush()
            if tenant:
                db.add(Membership(user_id=user.id, tenant_id=tenant))
            if role == "clinician":
                db.add(Membership(user_id=user.id, tenant_id=other_family))
        db.add_all([Subscription(tenant_id=family), Subscription(tenant_id=other_family)])
        db.commit()
    print("Created five synthetic demo accounts; parent consent is initially off")


if __name__ == "__main__":
    seed()
