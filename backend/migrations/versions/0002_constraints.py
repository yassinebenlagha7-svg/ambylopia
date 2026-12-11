"""Database invariants and indexes independent of API validation."""

from alembic import op

revision = "0002"
down_revision = "0001"


def upgrade():
    op.execute("""ALTER TABLE users ADD CONSTRAINT user_role_valid
        CHECK (role IN ('parent','child','clinician','admin'))""")
    op.execute("ALTER TABLE profiles ADD CONSTRAINT profile_tenant_unique UNIQUE (id,tenant_id)")
    for table in ("game_sessions", "consents"):
        op.execute(f"""ALTER TABLE {table} ADD CONSTRAINT {table}_profile_tenant_fk
            FOREIGN KEY (profile_id,tenant_id) REFERENCES profiles(id,tenant_id)""")
    op.execute("""ALTER TABLE game_sessions ADD CONSTRAINT game_metrics_valid CHECK (
        hits >= 0 AND attempts >= hits AND attempts <= 1000 AND difficulty BETWEEN 1 AND 5
        AND duration_seconds BETWEEN 0 AND 300 AND score >= 0
        AND reaction_ms >= 0 AND reaction_ms <= 30000)""")
    op.execute("""ALTER TABLE game_sessions ADD CONSTRAINT game_status_valid
        CHECK (status IN ('started','completed','abandoned'))""")
    op.execute("""ALTER TABLE game_sessions ADD CONSTRAINT game_name_valid
        CHECK (game IN ('star-catcher','orbit-breaker','pattern-pairs'))""")
    op.execute(
        "ALTER TABLE subscriptions ADD CONSTRAINT subscription_simulated CHECK (simulated IS TRUE)"
    )
    op.execute("CREATE INDEX sessions_profile_created ON game_sessions(profile_id,created_at DESC)")
    op.execute("CREATE INDEX consent_profile_created ON consents(profile_id,created_at DESC)")
    op.execute("CREATE INDEX audit_created ON audit_events(created_at DESC)")


def downgrade():
    raise RuntimeError("Destructive downgrade disabled")
