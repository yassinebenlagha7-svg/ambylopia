"""Initial schema with forced tenant and child-profile isolation."""

from alembic import op

revision = "0001"
down_revision = None


V1_TABLES = """
CREATE TABLE users (
    id varchar(36) PRIMARY KEY,
    username varchar(64) NOT NULL UNIQUE,
    password_hash varchar(256) NOT NULL,
    role varchar(16) NOT NULL,
    profile_id varchar(36),
    enabled boolean NOT NULL
);
CREATE TABLE memberships (
    id varchar(36) PRIMARY KEY,
    user_id varchar(36) NOT NULL REFERENCES users(id),
    tenant_id varchar(36) NOT NULL,
    UNIQUE (user_id, tenant_id)
);
CREATE INDEX ix_memberships_user_id ON memberships(user_id);
CREATE INDEX ix_memberships_tenant_id ON memberships(tenant_id);
CREATE TABLE auth_sessions (
    token_hash varchar(64) PRIMARY KEY,
    user_id varchar(36) NOT NULL REFERENCES users(id),
    csrf varchar(64) NOT NULL,
    expires_at timestamptz NOT NULL
);
CREATE INDEX ix_auth_sessions_user_id ON auth_sessions(user_id);
CREATE INDEX ix_auth_sessions_expires_at ON auth_sessions(expires_at);
CREATE TABLE profiles (
    id varchar(36) PRIMARY KEY,
    tenant_id varchar(36) NOT NULL,
    nickname varchar(32) NOT NULL,
    avatar varchar(16) NOT NULL,
    created_at timestamptz NOT NULL
);
CREATE INDEX ix_profiles_tenant_id ON profiles(tenant_id);
CREATE TABLE consents (
    id varchar(36) PRIMARY KEY,
    tenant_id varchar(36) NOT NULL,
    profile_id varchar(36) NOT NULL REFERENCES profiles(id),
    granted boolean NOT NULL,
    version varchar(20) NOT NULL,
    actor_id varchar(36) NOT NULL REFERENCES users(id),
    created_at timestamptz NOT NULL
);
CREATE INDEX ix_consents_tenant_id ON consents(tenant_id);
CREATE INDEX ix_consents_profile_id ON consents(profile_id);
CREATE TABLE game_sessions (
    id varchar(36) PRIMARY KEY,
    tenant_id varchar(36) NOT NULL,
    profile_id varchar(36) NOT NULL REFERENCES profiles(id),
    game varchar(24) NOT NULL,
    difficulty integer NOT NULL,
    score integer NOT NULL,
    hits integer NOT NULL,
    attempts integer NOT NULL,
    duration_seconds integer NOT NULL,
    status varchar(16) NOT NULL,
    reaction_ms double precision NOT NULL,
    created_at timestamptz NOT NULL
);
CREATE INDEX ix_game_sessions_tenant_id ON game_sessions(tenant_id);
CREATE INDEX ix_game_sessions_profile_id ON game_sessions(profile_id);
CREATE INDEX ix_game_sessions_created_at ON game_sessions(created_at);
CREATE TABLE subscriptions (
    tenant_id varchar(36) PRIMARY KEY,
    plan varchar(16) NOT NULL,
    status varchar(16) NOT NULL,
    simulated boolean NOT NULL,
    updated_at timestamptz NOT NULL
);
CREATE TABLE audit_events (
    id varchar(36) PRIMARY KEY,
    actor_id varchar(36) NOT NULL,
    action varchar(64) NOT NULL,
    detail json NOT NULL,
    created_at timestamptz NOT NULL
);
CREATE INDEX ix_audit_events_actor_id ON audit_events(actor_id);
"""


def upgrade():
    # Frozen snapshot of the v1 schema. Do not derive this from app.models:
    # later model changes must arrive through new migrations only.
    op.execute(V1_TABLES)
    op.execute("""
    CREATE FUNCTION app_role() RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = public, pg_temp AS $$
        SELECT role FROM users WHERE id = current_setting('app.user_id', true) AND enabled
    $$;
    CREATE FUNCTION app_access(tenant text, profile text DEFAULT NULL) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
        SELECT EXISTS (
          SELECT 1 FROM memberships m JOIN users u ON u.id = m.user_id
          WHERE m.tenant_id = tenant AND u.id = current_setting('app.user_id', true)
          AND u.enabled AND (u.role IN ('parent','clinician')
            OR (u.role = 'child' AND u.profile_id = profile))
        )
    $$;
    REVOKE ALL ON FUNCTION app_role() FROM PUBLIC;
    REVOKE ALL ON FUNCTION app_access(text,text) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION app_role(), app_access(text,text) TO amblyapp;
    """)
    for table, profile in [
        ("profiles", "id"),
        ("game_sessions", "profile_id"),
        ("consents", "profile_id"),
        ("subscriptions", "NULL"),
    ]:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE {table} FORCE ROW LEVEL SECURITY")
        predicate = f"app_access(tenant_id, {profile})"
        write_role = (
            "app_role() IN ('parent','child')"
            if table == "game_sessions"
            else "app_role() = 'parent'"
        )
        op.execute(f"CREATE POLICY read_rows ON {table} FOR SELECT TO amblyapp USING ({predicate})")
        op.execute(
            f"CREATE POLICY insert_rows ON {table} FOR INSERT TO amblyapp "
            f"WITH CHECK ({predicate} AND {write_role})"
        )
        op.execute(
            f"CREATE POLICY update_rows ON {table} FOR UPDATE TO amblyapp "
            f"USING ({predicate} AND {write_role}) "
            f"WITH CHECK ({predicate} AND {write_role})"
        )
        op.execute(
            f"CREATE POLICY delete_rows ON {table} FOR DELETE TO amblyapp "
            f"USING ({predicate} AND app_role() = 'parent')"
        )
    op.execute("GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO amblyapp")
    op.execute("REVOKE ALL ON alembic_version FROM amblyapp")
    op.execute("REVOKE INSERT, UPDATE, DELETE ON memberships FROM amblyapp")
    op.execute("REVOKE INSERT, DELETE ON users FROM amblyapp")
    op.execute("REVOKE UPDATE ON users FROM amblyapp")
    op.execute("GRANT UPDATE (enabled) ON users TO amblyapp")
    op.execute("REVOKE UPDATE, DELETE ON audit_events FROM amblyapp")


def downgrade():
    raise RuntimeError("Destructive downgrade is disabled; restore an approved backup instead")
