"""Initial schema with forced tenant and child-profile isolation."""

from alembic import op

from app.models import Base

revision = "0001"
down_revision = None


def upgrade():
    Base.metadata.create_all(op.get_bind())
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
