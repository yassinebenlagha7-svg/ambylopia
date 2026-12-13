"""AmblyPlay 2.0 - Expanded schema with all 12 modules."""

from alembic import op
import sqlalchemy as sa

revision = "0003_amblyplay_20_expansion"
down_revision = "0002"

def upgrade():
    # Create enums
    op.execute("CREATE TYPE role_enum AS ENUM ('parent','child','clinician','admin')")
    op.execute("CREATE TYPE game_status_enum AS ENUM ('started','completed','abandoned','paused')")
    op.execute("CREATE TYPE consent_status_enum AS ENUM ('granted','revoked','expired')")
    op.execute("CREATE TYPE subscription_plan_enum AS ENUM ('basic','premium','clinic','enterprise')")
    op.execute("CREATE TYPE subscription_status_enum AS ENUM ('active','cancelled','past_due','trialing','expired')")
    op.execute("CREATE TYPE game_category_enum AS ENUM ('coordination','timing_focus','pattern_play','memory','rhythm','maze_tracking','aiming','nurturing')")
    op.execute("CREATE TYPE exercise_type_enum AS ENUM ('fusion','stereo_depth','suppression','contrast','vergence','accommodation')")
    op.execute("CREATE TYPE assessment_type_enum AS ENUM ('visual_acuity','contrast_sensitivity','stereoacuity','suppression_mapping','fixation_stability','reading_speed')")
    op.execute("CREATE TYPE cv_session_type_enum AS ENUM ('hand_tracking','gesture_recognition','gaze_estimation','head_position')")

    # Users - extend existing
    op.add_column("users", sa.Column("email", sa.String(255), nullable=True))
    op.add_column("users", sa.Column("role", sa.Enum("parent","child","clinician","admin", name="role_enum"), nullable=False, server_default="parent"))
    op.add_column("users", sa.Column("mfa_enabled", sa.Boolean(), nullable=False, server_default="false"))
    op.add_column("users", sa.Column("mfa_secret", sa.String(64), nullable=True))
    op.add_column("users", sa.Column("last_login", sa.DateTime(timezone=True), nullable=True))
    op.add_column("users", sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()))
    op.add_column("users", sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now(), onupdate=sa.func.now()))
    op.create_index("ix_users_email", "users", ["email"])

    # Memberships - extend
    op.add_column("memberships", sa.Column("role", sa.String(32), nullable=False, server_default="member"))
    op.add_column("memberships", sa.Column("invited_by", sa.String(36), sa.ForeignKey("users.id"), nullable=True))
    op.add_column("memberships", sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()))

    # AuthSessions - extend
    op.add_column("auth_sessions", sa.Column("device_info", sa.JSON(), nullable=False, server_default="{}"))
    op.add_column("auth_sessions", sa.Column("ip_address", sa.String(45), nullable=True))
    op.add_column("auth_sessions", sa.Column("user_agent", sa.Text(), nullable=True))
    op.add_column("auth_sessions", sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()))
    op.add_column("auth_sessions", sa.Column("last_activity", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()))

    # Profiles - extend
    op.add_column("profiles", sa.Column("theme", sa.String(32), nullable=False, server_default="default"))
    op.add_column("profiles", sa.Column("language", sa.String(8), nullable=False, server_default="en"))
    op.add_column("profiles", sa.Column("age_group", sa.String(16), nullable=True))
    op.add_column("profiles", sa.Column("accessibility", sa.JSON(), nullable=False, server_default="{}"))
    op.add_column("profiles", sa.Column("preferences", sa.JSON(), nullable=False, server_default="{}"))
    op.add_column("profiles", sa.Column("xp", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("profiles", sa.Column("level", sa.Integer(), nullable=False, server_default="1"))
    op.add_column("profiles", sa.Column("streak_days", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("profiles", sa.Column("last_active", sa.DateTime(timezone=True), nullable=True))
    op.add_column("profiles", sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now(), onupdate=sa.func.now()))

    # Consents - extend
    op.add_column("consents", sa.Column("scope", sa.String(64), nullable=False, server_default="gameplay"))
    op.add_column("consents", sa.Column("ip_address", sa.String(45), nullable=True))
    op.add_column("consents", sa.Column("user_agent", sa.Text(), nullable=True))
    op.add_column("consents", sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True))

    # GameSessions - extend
    op.alter_column("game_sessions", "game", new_column_name="game_id", existing_type=sa.String(24))
    op.add_column("game_sessions", sa.Column("status", sa.Enum("started","completed","abandoned","paused", name="game_status_enum"), nullable=False, server_default="started"))
    op.add_column("game_sessions", sa.Column("metrics", sa.JSON(), nullable=False, server_default="{}"))
    op.add_column("game_sessions", sa.Column("calibration_id", sa.String(36), sa.ForeignKey("calibrations.id"), nullable=True))
    op.add_column("game_sessions", sa.Column("cv_session_id", sa.String(36), sa.ForeignKey("cv_sessions.id"), nullable=True))
    op.add_column("game_sessions", sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True))

    # New tables
    op.execute("""
    CREATE TABLE games (
        id VARCHAR(64) PRIMARY KEY,
        name VARCHAR(128) NOT NULL,
        tag VARCHAR(32) NOT NULL,
        description TEXT NOT NULL,
        category game_category_enum NOT NULL,
        icon VARCHAR(8) NOT NULL,
        color VARCHAR(16) NOT NULL,
        version VARCHAR(16) NOT NULL DEFAULT '1.0.0',
        min_difficulty INTEGER NOT NULL DEFAULT 1,
        max_difficulty INTEGER NOT NULL DEFAULT 10,
        default_duration INTEGER NOT NULL DEFAULT 60,
        config_schema JSONB NOT NULL DEFAULT '{}',
        assets JSONB NOT NULL DEFAULT '{}',
        enabled BOOLEAN NOT NULL DEFAULT true,
        requires_consent BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    """)

    op.execute("""
    CREATE TABLE exercises (
        id VARCHAR(64) PRIMARY KEY,
        name VARCHAR(128) NOT NULL,
        type exercise_type_enum NOT NULL,
        description TEXT NOT NULL,
        instructions TEXT NOT NULL,
        target_metric VARCHAR(64) NOT NULL,
        unit VARCHAR(32) NOT NULL,
        min_value DOUBLE PRECISION NOT NULL,
        max_value DOUBLE PRECISION NOT NULL,
        config_schema JSONB NOT NULL DEFAULT '{}',
        version VARCHAR(16) NOT NULL DEFAULT '1.0.0',
        enabled BOOLEAN NOT NULL DEFAULT true,
        requires_consent BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    """)

    op.execute("""
    CREATE TABLE exercise_sessions (
        id VARCHAR(36) PRIMARY KEY,
        tenant_id VARCHAR(36) NOT NULL,
        profile_id VARCHAR(36) NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        exercise_id VARCHAR(64) NOT NULL REFERENCES exercises(id),
        difficulty INTEGER NOT NULL DEFAULT 1,
        score DOUBLE PRECISION NOT NULL DEFAULT 0,
        metric_value DOUBLE PRECISION NOT NULL DEFAULT 0,
        metric_unit VARCHAR(32) NOT NULL,
        duration_seconds INTEGER NOT NULL DEFAULT 0,
        status game_status_enum NOT NULL DEFAULT 'started',
        metrics JSONB NOT NULL DEFAULT '{}',
        calibration_id VARCHAR(36) REFERENCES calibrations(id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        completed_at TIMESTAMPTZ
    )
    CREATE INDEX ix_exercise_sessions_profile_created ON exercise_sessions(profile_id, created_at DESC)
    """)

    op.execute("""
    CREATE TABLE assessments (
        id VARCHAR(64) PRIMARY KEY,
        name VARCHAR(128) NOT NULL,
        type assessment_type_enum NOT NULL,
        description TEXT NOT NULL,
        protocol JSONB NOT NULL DEFAULT '{}',
        jspsych_timeline JSONB NOT NULL DEFAULT '{}',
        target_metrics JSONB NOT NULL DEFAULT '[]',
        version VARCHAR(16) NOT NULL DEFAULT '1.0.0',
        enabled BOOLEAN NOT NULL DEFAULT true,
        requires_clinician BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    """)

    op.execute("""
    CREATE TABLE assessment_sessions (
        id VARCHAR(36) PRIMARY KEY,
        tenant_id VARCHAR(36) NOT NULL,
        profile_id VARCHAR(36) NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        assessment_id VARCHAR(64) NOT NULL REFERENCES assessments(id),
        clinician_id VARCHAR(36) REFERENCES users(id),
        status game_status_enum NOT NULL DEFAULT 'started',
        results JSONB NOT NULL DEFAULT '{}',
        raw_data JSONB NOT NULL DEFAULT '{}',
        duration_seconds INTEGER NOT NULL DEFAULT 0,
        calibration_id VARCHAR(36) REFERENCES calibrations(id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        completed_at TIMESTAMPTZ
    )
    CREATE INDEX ix_assessment_sessions_profile_created ON assessment_sessions(profile_id, created_at DESC)
    """)

    op.execute("""
    CREATE TABLE calibrations (
        id VARCHAR(36) PRIMARY KEY,
        tenant_id VARCHAR(36) NOT NULL,
        profile_id VARCHAR(36) NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        name VARCHAR(64) NOT NULL DEFAULT 'default',
        screen_width_mm DOUBLE PRECISION,
        screen_height_mm DOUBLE PRECISION,
        screen_diagonal_inch DOUBLE PRECISION,
        ppi DOUBLE PRECISION,
        viewing_distance_cm DOUBLE PRECISION,
        red_gain DOUBLE PRECISION NOT NULL DEFAULT 1.0,
        green_gain DOUBLE PRECISION NOT NULL DEFAULT 1.0,
        blue_gain DOUBLE PRECISION NOT NULL DEFAULT 1.0,
        cyan_gain DOUBLE PRECISION NOT NULL DEFAULT 1.0,
        gamma DOUBLE PRECISION NOT NULL DEFAULT 2.2,
        swap_channels BOOLEAN NOT NULL DEFAULT false,
        anaglyph_mode VARCHAR(16) NOT NULL DEFAULT 'red-cyan',
        validation_score DOUBLE PRECISION,
        is_default BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    CREATE INDEX ix_calibrations_profile ON calibrations(profile_id)
    """)

    op.execute("""
    CREATE TABLE cv_sessions (
        id VARCHAR(36) PRIMARY KEY,
        tenant_id VARCHAR(36) NOT NULL,
        profile_id VARCHAR(36) NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        type cv_session_type_enum NOT NULL,
        status game_status_enum NOT NULL DEFAULT 'started',
        config JSONB NOT NULL DEFAULT '{}',
        metrics JSONB NOT NULL DEFAULT '{}',
        consent_given BOOLEAN NOT NULL DEFAULT false,
        started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        ended_at TIMESTAMPTZ
    )
    CREATE INDEX ix_cv_sessions_profile_created ON cv_sessions(profile_id, created_at DESC)
    """)

    op.execute("""
    CREATE TABLE adaptation_logs (
        id VARCHAR(36) PRIMARY KEY,
        tenant_id VARCHAR(36) NOT NULL,
        profile_id VARCHAR(36) NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        session_type VARCHAR(32) NOT NULL,
        session_id VARCHAR(36) NOT NULL,
        previous_difficulty INTEGER NOT NULL,
        recommended_difficulty INTEGER NOT NULL,
        reason TEXT NOT NULL,
        shap_values JSONB NOT NULL DEFAULT '{}',
        features JSONB NOT NULL DEFAULT '{}',
        accepted BOOLEAN,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    CREATE INDEX ix_adaptation_logs_profile_created ON adaptation_logs(profile_id, created_at DESC)
    """)

    op.execute("""
    CREATE TABLE achievements (
        id VARCHAR(64) PRIMARY KEY,
        name VARCHAR(128) NOT NULL,
        description TEXT NOT NULL,
        category VARCHAR(32) NOT NULL,
        icon VARCHAR(8) NOT NULL,
        color VARCHAR(16) NOT NULL,
        criteria JSONB NOT NULL DEFAULT '{}',
        xp_reward INTEGER NOT NULL DEFAULT 0,
        rarity VARCHAR(16) NOT NULL DEFAULT 'common',
        enabled BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    """)

    op.execute("""
    CREATE TABLE profile_achievements (
        id VARCHAR(36) PRIMARY KEY,
        profile_id VARCHAR(36) NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        achievement_id VARCHAR(64) NOT NULL REFERENCES achievements(id),
        earned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        progress JSONB NOT NULL DEFAULT '{}',
        UNIQUE (profile_id, achievement_id)
    )
    """)

    # Subscriptions - extend
    op.add_column("subscriptions", sa.Column("plan", sa.Enum("basic","premium","clinic","enterprise", name="subscription_plan_enum"), nullable=False, server_default="basic"))
    op.add_column("subscriptions", sa.Column("status", sa.Enum("active","cancelled","past_due","trialing","expired", name="subscription_status_enum"), nullable=False, server_default="active"))
    op.add_column("subscriptions", sa.Column("trial_ends_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("subscriptions", sa.Column("billing_cycle", sa.String(16), nullable=False, server_default="monthly"))
    op.add_column("subscriptions", sa.Column("price_cents", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("subscriptions", sa.Column("currency", sa.String(3), nullable=False, server_default="USD"))
    op.add_column("subscriptions", sa.Column("payment_method_id", sa.String(64), nullable=True))
    op.add_column("subscriptions", sa.Column("customer_id", sa.String(64), nullable=True))
    op.add_column("subscriptions", sa.Column("entitlements", sa.JSON(), nullable=False, server_default="{}"))
    op.add_column("subscriptions", sa.Column("metadata", sa.JSON(), nullable=False, server_default="{}"))
    op.add_column("subscriptions", sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()))

    op.execute("""
    CREATE TABLE research_protocols (
        id VARCHAR(64) PRIMARY KEY,
        name VARCHAR(128) NOT NULL,
        description TEXT NOT NULL,
        hypothesis TEXT NOT NULL,
        design JSONB NOT NULL DEFAULT '{}',
        inclusion_criteria JSONB NOT NULL DEFAULT '{}',
        exclusion_criteria JSONB NOT NULL DEFAULT '{}',
        primary_outcomes JSONB NOT NULL DEFAULT '[]',
        secondary_outcomes JSONB NOT NULL DEFAULT '[]',
        sample_size INTEGER NOT NULL DEFAULT 0,
        randomization JSONB NOT NULL DEFAULT '{}',
        blinding VARCHAR(32) NOT NULL DEFAULT 'none',
        irb_number VARCHAR(64),
        irb_approval_date TIMESTAMPTZ,
        status VARCHAR(32) NOT NULL DEFAULT 'draft',
        version VARCHAR(16) NOT NULL DEFAULT '1.0.0',
        created_by VARCHAR(36) NOT NULL REFERENCES users(id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    """)

    op.execute("""
    CREATE TABLE research_enrollments (
        id VARCHAR(36) PRIMARY KEY,
        protocol_id VARCHAR(64) NOT NULL REFERENCES research_protocols(id),
        profile_id VARCHAR(36) NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        clinician_id VARCHAR(36) NOT NULL REFERENCES users(id),
        group VARCHAR(32) NOT NULL DEFAULT 'control',
        consent_version VARCHAR(20) NOT NULL,
        consented_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        status VARCHAR(32) NOT NULL DEFAULT 'active',
        completed_at TIMESTAMPTZ
    )
    CREATE INDEX ix_research_enrollments_protocol ON research_enrollments(protocol_id)
    CREATE INDEX ix_research_enrollments_profile ON research_enrollments(profile_id)
    """)

    # AuditEvents - extend
    op.add_column("audit_events", sa.Column("resource_type", sa.String(64), nullable=True))
    op.add_column("audit_events", sa.Column("resource_id", sa.String(36), nullable=True))
    op.add_column("audit_events", sa.Column("ip_address", sa.String(45), nullable=True))
    op.add_column("audit_events", sa.Column("user_agent", sa.Text(), nullable=True))
    op.add_column("audit_events", sa.Column("session_id", sa.String(64), nullable=True))
    op.add_column("audit_events", sa.Column("risk_level", sa.String(16), nullable=False, server_default="low"))
    op.add_column("audit_events", sa.Column("compliance_tags", sa.JSON(), nullable=False, server_default="[]"))
    op.create_index("ix_audit_actor_created", "audit_events", ["actor_id", "created_at"])
    op.create_index("ix_audit_action_created", "audit_events", ["action", "created_at"])

    op.execute("""
    CREATE TABLE export_jobs (
        id VARCHAR(36) PRIMARY KEY,
        tenant_id VARCHAR(36) NOT NULL,
        requested_by VARCHAR(36) NOT NULL REFERENCES users(id),
        type VARCHAR(32) NOT NULL,
        format VARCHAR(16) NOT NULL DEFAULT 'json',
        scope JSONB NOT NULL DEFAULT '{}',
        status VARCHAR(32) NOT NULL DEFAULT 'pending',
        file_path VARCHAR(512),
        file_size INTEGER,
        expires_at TIMESTAMPTZ,
        error TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        completed_at TIMESTAMPTZ
    )
    """)

    op.execute("""
    CREATE TABLE notifications (
        id VARCHAR(36) PRIMARY KEY,
        tenant_id VARCHAR(36) NOT NULL,
        user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        type VARCHAR(32) NOT NULL,
        title VARCHAR(128) NOT NULL,
        message TEXT NOT NULL,
        data JSONB NOT NULL DEFAULT '{}',
        read BOOLEAN NOT NULL DEFAULT false,
        read_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    CREATE INDEX ix_notifications_user_created ON notifications(user_id, created_at DESC)
    """)

    op.execute("""
    CREATE TABLE feature_flags (
        id VARCHAR(64) PRIMARY KEY,
        name VARCHAR(128) NOT NULL,
        description TEXT NOT NULL,
        enabled BOOLEAN NOT NULL DEFAULT false,
        rollout_percentage INTEGER NOT NULL DEFAULT 0,
        targeting_rules JSONB NOT NULL DEFAULT '{}',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    """)

    # RLS Policies for new tables
    for table, profile_col in [
        ("games", "NULL"),
        ("exercises", "NULL"),
        ("exercise_sessions", "profile_id"),
        ("assessments", "NULL"),
        ("assessment_sessions", "profile_id"),
        ("calibrations", "profile_id"),
        ("cv_sessions", "profile_id"),
        ("adaptation_logs", "profile_id"),
        ("achievements", "NULL"),
        ("profile_achievements", "profile_id"),
        ("research_protocols", "NULL"),
        ("research_enrollments", "profile_id"),
        ("export_jobs", "NULL"),
        ("notifications", "user_id"),
        ("feature_flags", "NULL"),
    ]:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE {table} FORCE ROW LEVEL SECURITY")
        if profile_col != "NULL":
            op.execute(f"CREATE POLICY read_rows ON {table} FOR SELECT TO amblyapp USING (app_access(tenant_id, {profile_col}))")
            op.execute(f"CREATE POLICY insert_rows ON {table} FOR INSERT TO amblyapp WITH CHECK (app_access(tenant_id, {profile_col}) AND app_role() IN ('parent','child','clinician'))")
            op.execute(f"CREATE POLICY update_rows ON {table} FOR UPDATE TO amblyapp USING (app_access(tenant_id, {profile_col}) AND app_role() IN ('parent','child','clinician')) WITH CHECK (app_access(tenant_id, {profile_col}) AND app_role() IN ('parent','child','clinician'))")
            op.execute(f"CREATE POLICY delete_rows ON {table} FOR DELETE TO amblyapp USING (app_access(tenant_id, {profile_col}) AND app_role() = 'parent')")
        else:
            # Read-only for reference tables (games, exercises, assessments, achievements, research_protocols, feature_flags)
            if table in ("games", "exercises", "assessments", "achievements", "feature_flags"):
                op.execute(f"CREATE POLICY read_rows ON {table} FOR SELECT TO amblyapp USING (enabled)")
            elif table in ("research_protocols",):
                op.execute(f"CREATE POLICY read_rows ON {table} FOR SELECT TO amblyapp USING (app_role() IN ('clinician','admin'))")
                op.execute(f"CREATE POLICY insert_rows ON {table} FOR INSERT TO amblyapp WITH CHECK (app_role() IN ('clinician','admin'))")
                op.execute(f"CREATE POLICY update_rows ON {table} FOR UPDATE TO amblyapp USING (app_role() IN ('clinician','admin')) WITH CHECK (app_role() IN ('clinician','admin'))")
            elif table in ("export_jobs",):
                op.execute(f"CREATE POLICY read_rows ON {table} FOR SELECT TO amblyapp USING (app_access(tenant_id, NULL) AND requested_by = current_setting('app.user_id', true))")
                op.execute(f"CREATE POLICY insert_rows ON {table} FOR INSERT TO amblyapp WITH CHECK (app_access(tenant_id, NULL) AND requested_by = current_setting('app.user_id', true) AND app_role() = 'parent')")
            elif table in ("notifications",):
                op.execute(f"CREATE POLICY read_rows ON {table} FOR SELECT TO amblyapp USING (app_access(tenant_id, NULL) AND user_id = current_setting('app.user_id', true))")
                op.execute(f"CREATE POLICY update_rows ON {table} FOR UPDATE TO amblyapp USING (app_access(tenant_id, NULL) AND user_id = current_setting('app.user_id', true)) WITH CHECK (app_access(tenant_id, NULL) AND user_id = current_setting('app.user_id', true))")

    op.execute("GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO amblyapp")
    op.execute("REVOKE ALL ON alembic_version FROM amblyapp")


def downgrade():
    raise RuntimeError("Destructive downgrade is disabled; restore an approved backup instead")