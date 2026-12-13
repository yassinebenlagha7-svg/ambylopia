"""Parent self-registration through a narrow SECURITY DEFINER function.

The runtime role still cannot insert into ``users`` or ``memberships`` directly. It may
only call ``register_parent``, which can create nothing but an enabled *parent* account
in a brand-new family, and records which privacy-notice version was accepted.
Additive only: existing rows are untouched.
"""

from alembic import op

revision = "0004"
down_revision = "0003"


def upgrade():
    op.execute("ALTER TABLE users ADD COLUMN privacy_version varchar(32)")
    op.execute("ALTER TABLE users ADD COLUMN privacy_accepted_at timestamptz")
    op.execute("ALTER TABLE users ADD COLUMN created_at timestamptz")
    op.execute("""
    CREATE FUNCTION register_parent(p_username text, p_hash text, p_privacy text)
    RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
    DECLARE
        uid text := gen_random_uuid()::text;
    BEGIN
        IF p_username !~ '^[a-z0-9_-]{3,64}$' OR p_username LIKE 'demo-%' THEN
            RAISE EXCEPTION 'invalid username' USING ERRCODE = '22023';
        END IF;
        IF p_hash !~ '^\\$argon2id\\$' THEN
            RAISE EXCEPTION 'invalid password hash' USING ERRCODE = '22023';
        END IF;
        IF p_privacy IS NULL OR length(p_privacy) NOT BETWEEN 1 AND 32 THEN
            RAISE EXCEPTION 'privacy notice not accepted' USING ERRCODE = '22023';
        END IF;
        INSERT INTO users (id, username, password_hash, role, profile_id, enabled,
                           privacy_version, privacy_accepted_at, created_at)
        VALUES (uid, p_username, p_hash, 'parent', NULL, true, p_privacy, now(), now());
        INSERT INTO memberships (id, user_id, tenant_id)
        VALUES (gen_random_uuid()::text, uid, gen_random_uuid()::text);
        RETURN uid;
    END
    $$;
    REVOKE ALL ON FUNCTION register_parent(text, text, text) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION register_parent(text, text, text) TO amblyapp;

    -- Right to erasure for the signed-in parent. Profiles must already be erased
    -- through the normal API (which removes all child data); this removes the rest.
    CREATE FUNCTION delete_own_account() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
    DECLARE
        uid text := current_setting('app.user_id', true);
        me users%ROWTYPE;
    BEGIN
        SELECT * INTO me FROM users WHERE id = uid AND enabled;
        IF NOT FOUND OR me.role <> 'parent' THEN
            RAISE EXCEPTION 'only an enabled parent can delete their account'
                USING ERRCODE = '42501';
        END IF;
        IF me.username LIKE 'demo-%' THEN
            RAISE EXCEPTION 'demo accounts cannot be deleted' USING ERRCODE = '42501';
        END IF;
        IF EXISTS (SELECT 1 FROM profiles p JOIN memberships m ON m.tenant_id = p.tenant_id
                   WHERE m.user_id = uid) THEN
            RAISE EXCEPTION 'erase all profiles first' USING ERRCODE = '55000';
        END IF;
        DELETE FROM subscriptions s USING memberships m
            WHERE m.user_id = uid AND s.tenant_id = m.tenant_id;
        DELETE FROM auth_sessions WHERE user_id = uid;
        DELETE FROM memberships WHERE tenant_id IN
            (SELECT tenant_id FROM memberships WHERE user_id = uid);
        DELETE FROM users WHERE id = uid;
    END
    $$;
    REVOKE ALL ON FUNCTION delete_own_account() FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION delete_own_account() TO amblyapp;
    """)


def downgrade():
    raise RuntimeError("Destructive downgrade is disabled; restore an approved backup instead")
