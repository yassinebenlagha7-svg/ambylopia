"""Idempotent synthetic-only seed; run with migration credentials.

Set SEED_DEMO_HISTORY=true to also generate two weeks of clearly synthetic play
history for demonstrations. History is only generated together with fresh accounts,
so an existing database is never modified.
"""

import os
import random
from datetime import timedelta

from pwdlib import PasswordHash
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.models import (
    Consent,
    ContrastChange,
    GameSession,
    Membership,
    Profile,
    Subscription,
    TrainingSettings,
    User,
    new_id,
    now,
)
from app.services.adaptive import next_fellow_contrast
from app.services.analytics import HEATMAP_CELLS

GAMES = ["star-catcher", "orbit-breaker", "pattern-pairs", "glow-finder", "comet-tracker"]


def synthetic_history(db: Session, profile: Profile, parent: User, settings: TrainingSettings):
    """Plausible-looking but entirely generated rounds, with adaptive contrast applied."""
    rng = random.Random(2209)
    db.add(
        Consent(
            tenant_id=profile.tenant_id,
            profile_id=profile.id,
            granted=True,
            actor_id=parent.id,
            created_at=now() - timedelta(days=15),
        )
    )
    contrast = settings.fellow_contrast
    for day in range(14, 0, -1):
        if rng.random() < 0.2:
            continue
        for slot in range(rng.choice([1, 2, 2, 3])):
            game = rng.choice(GAMES)
            attempts = rng.randint(14, 30)
            skill = min(0.95, 0.55 + (14 - day) * 0.025)
            hits = sum(rng.random() < skill for _ in range(attempts))
            when = now() - timedelta(days=day, hours=rng.randint(0, 6), minutes=slot * 9)
            hit_cells = [0] * HEATMAP_CELLS
            miss_cells = [0] * HEATMAP_CELLS
            for i in range(attempts):
                cell = rng.randrange(HEATMAP_CELLS)
                (hit_cells if i < hits else miss_cells)[cell] += 1
            session = GameSession(
                tenant_id=profile.tenant_id,
                profile_id=profile.id,
                game=game,
                difficulty=min(5, 1 + (14 - day) // 4),
                hits=hits,
                attempts=attempts,
                duration_seconds=60,
                status="completed",
                reaction_ms=rng.uniform(450, 900),
                created_at=when,
                fellow_contrast=contrast,
                heatmap={"hits": hit_cells, "misses": miss_cells},
                metrics={"contrast_threshold": round(max(0.05, 0.4 - (14 - day) * 0.02), 2)}
                if game == "glow-finder"
                else None,
            )
            session.score = hits * 10 * session.difficulty
            db.add(session)
            db.flush()
            step = next_fellow_contrast(contrast, hits, attempts)
            if step.changed:
                db.add(
                    ContrastChange(
                        tenant_id=profile.tenant_id,
                        profile_id=profile.id,
                        session_id=session.id,
                        previous=step.previous,
                        current=step.current,
                        source="adaptive",
                        reason=step.reason,
                        created_at=when,
                    )
                )
                contrast = step.current
    settings.fellow_contrast = contrast


def seed() -> None:
    password = os.environ.get("DEMO_PASSWORD", "")
    if len(password) < 16:
        raise RuntimeError("DEMO_PASSWORD must contain at least 16 characters")
    engine = create_engine(os.environ["MIGRATION_DATABASE_URL"])
    with Session(engine) as db:
        if db.scalar(select(User).where(User.username == "demo-parent")):
            print("Synthetic demo accounts already exist; nothing changed")
            return
        family, other_family = new_id(), new_id()
        profile = Profile(tenant_id=family, nickname="Nova Fox", avatar="fox")
        second = Profile(tenant_id=other_family, nickname="Luna Owl", avatar="owl")
        db.add_all([profile, second])
        db.flush()
        settings = TrainingSettings(profile_id=profile.id, tenant_id=family)
        db.add_all([settings, TrainingSettings(profile_id=second.id, tenant_id=other_family)])
        hashed = PasswordHash.recommended().hash(password)
        accounts = {}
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
            accounts[name] = user
            if tenant:
                db.add(Membership(user_id=user.id, tenant_id=tenant))
            if role == "clinician":
                db.add(Membership(user_id=user.id, tenant_id=other_family))
        db.add_all([Subscription(tenant_id=family), Subscription(tenant_id=other_family)])
        history = os.environ.get("SEED_DEMO_HISTORY", "").lower() == "true"
        if history:
            synthetic_history(db, profile, accounts["demo-parent"], settings)
        db.commit()
    print(
        "Created five synthetic demo accounts"
        + (" with two weeks of synthetic play history" if history else "; consent is off")
    )


if __name__ == "__main__":
    seed()
