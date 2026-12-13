"""Per-profile training settings, adaptive contrast history and richer session data.

Additive only: existing rows are preserved, new game_sessions columns are nullable,
and every existing profile receives default settings.
"""

from alembic import op

revision = "0003"
down_revision = "0002"

GAMES = ("star-catcher", "orbit-breaker", "pattern-pairs", "glow-finder", "comet-tracker")


def upgrade():
    op.execute("""
    CREATE TABLE training_settings (
        profile_id varchar(36) PRIMARY KEY,
        tenant_id varchar(36) NOT NULL,
        red_gain double precision NOT NULL DEFAULT 1.0,
        cyan_gain double precision NOT NULL DEFAULT 1.0,
        fellow_channel varchar(8) NOT NULL DEFAULT 'cyan',
        contrast_mode varchar(8) NOT NULL DEFAULT 'adaptive',
        fellow_contrast double precision NOT NULL DEFAULT 0.3,
        daily_minutes_limit integer NOT NULL DEFAULT 20,
        camera_features boolean NOT NULL DEFAULT false,
        updated_by varchar(36),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT training_settings_profile_tenant_fk
            FOREIGN KEY (profile_id, tenant_id) REFERENCES profiles(id, tenant_id),
        CONSTRAINT training_gains_valid
            CHECK (red_gain BETWEEN 0.2 AND 1.0 AND cyan_gain BETWEEN 0.2 AND 1.0),
        CONSTRAINT training_channel_valid CHECK (fellow_channel IN ('red','cyan')),
        CONSTRAINT training_mode_valid CHECK (contrast_mode IN ('adaptive','manual')),
        CONSTRAINT training_contrast_valid CHECK (fellow_contrast BETWEEN 0.1 AND 1.0),
        CONSTRAINT training_limit_valid CHECK (daily_minutes_limit BETWEEN 5 AND 60)
    );
    CREATE INDEX ix_training_settings_tenant_id ON training_settings(tenant_id);

    CREATE TABLE contrast_changes (
        id varchar(36) PRIMARY KEY,
        tenant_id varchar(36) NOT NULL,
        profile_id varchar(36) NOT NULL,
        session_id varchar(36),
        previous double precision NOT NULL,
        current double precision NOT NULL,
        source varchar(12) NOT NULL,
        reason varchar(200) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT contrast_changes_profile_tenant_fk
            FOREIGN KEY (profile_id, tenant_id) REFERENCES profiles(id, tenant_id),
        CONSTRAINT contrast_values_valid
            CHECK (previous BETWEEN 0.1 AND 1.0 AND current BETWEEN 0.1 AND 1.0),
        CONSTRAINT contrast_source_valid CHECK (source IN ('adaptive','parent','clinician'))
    );
    CREATE INDEX contrast_changes_profile_created
        ON contrast_changes(profile_id, created_at DESC);

    ALTER TABLE game_sessions
        ADD COLUMN fellow_contrast double precision,
        ADD COLUMN heatmap json,
        ADD COLUMN engagement json,
        ADD COLUMN metrics json,
        ADD CONSTRAINT game_contrast_valid
            CHECK (fellow_contrast IS NULL OR fellow_contrast BETWEEN 0.1 AND 1.0);
    ALTER TABLE game_sessions DROP CONSTRAINT game_name_valid;
    """)
    games = ",".join(f"'{g}'" for g in GAMES)
    op.execute(
        f"ALTER TABLE game_sessions ADD CONSTRAINT game_name_valid CHECK (game IN ({games}))"
    )
    op.execute("""
    INSERT INTO training_settings (profile_id, tenant_id)
    SELECT id, tenant_id FROM profiles
    ON CONFLICT (profile_id) DO NOTHING
    """)

    # Children may trigger automatic contrast adaptation when they finish a round, so
    # they can update settings rows of their own profile; the API restricts which
    # fields each role may change. Only parents may delete (profile erasure).
    for table in ("training_settings", "contrast_changes"):
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE {table} FORCE ROW LEVEL SECURITY")
        predicate = "app_access(tenant_id, profile_id)"
        writers = "app_role() IN ('parent','child','clinician')"
        op.execute(f"CREATE POLICY read_rows ON {table} FOR SELECT TO amblyapp USING ({predicate})")
        op.execute(
            f"CREATE POLICY insert_rows ON {table} FOR INSERT TO amblyapp "
            f"WITH CHECK ({predicate} AND {writers})"
        )
        op.execute(
            f"CREATE POLICY delete_rows ON {table} FOR DELETE TO amblyapp "
            f"USING ({predicate} AND app_role() = 'parent')"
        )
    writers = "app_access(tenant_id, profile_id) AND app_role() IN ('parent','child','clinician')"
    op.execute(
        "CREATE POLICY update_rows ON training_settings FOR UPDATE TO amblyapp "
        f"USING ({writers}) WITH CHECK ({writers})"
    )
    op.execute("GRANT SELECT, INSERT, UPDATE, DELETE ON training_settings TO amblyapp")
    # The contrast history is append-only for the application.
    op.execute("GRANT SELECT, INSERT, DELETE ON contrast_changes TO amblyapp")


def downgrade():
    raise RuntimeError("Destructive downgrade disabled; restore an approved backup instead")
