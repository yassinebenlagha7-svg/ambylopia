"""Idempotent synthetic-only seed; run with migration credentials."""

import os
from datetime import UTC, datetime, timedelta

from pwdlib import PasswordHash
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.models import (
    Membership,
    Profile,
    Subscription,
    User,
    Game,
    Exercise,
    Assessment,
    Calibration,
    Achievement,
    FeatureFlag,
    new_id,
    Role,
    GameCategory,
    ExerciseType,
    AssessmentType,
    SubscriptionPlan,
    SubscriptionStatus,
)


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

        # Create profiles
        profile = Profile(
            tenant_id=family,
            nickname="Nova Fox",
            avatar="fox",
            theme="space",
            language="en",
            age_group="6-8",
            xp=0,
            level=1,
        )
        second = Profile(
            tenant_id=other_family,
            nickname="Luna Owl",
            avatar="owl",
            theme="forest",
            language="en",
            age_group="8-10",
            xp=0,
            level=1,
        )
        db.add_all([profile, second])
        db.flush()

        # Create users
        hashed = PasswordHash.recommended().hash(password)
        users = {}
        for name, role, tenant, child_id in [
            ("demo-parent", Role.PARENT, family, None),
            ("demo-child", Role.CHILD, family, profile.id),
            ("demo-clinician", Role.CLINICIAN, family, None),
            ("demo-admin", Role.ADMIN, None, None),
            ("demo-other-parent", Role.PARENT, other_family, None),
        ]:
            user = User(username=name, role=role, password_hash=hashed, profile_id=child_id)
            db.add(user)
            db.flush()
            users[name] = user
            if tenant:
                db.add(Membership(user_id=user.id, tenant_id=tenant))
            if role == Role.CLINICIAN:
                db.add(Membership(user_id=user.id, tenant_id=other_family))

        # Subscriptions
        db.add_all([
            Subscription(
                tenant_id=family,
                plan=SubscriptionPlan.BASIC,
                status=SubscriptionStatus.ACTIVE,
                price_cents=999,
                entitlements={"games": True, "exercises": True, "assessments": False, "ai_engine": False},
            ),
            Subscription(
                tenant_id=other_family,
                plan=SubscriptionPlan.PREMIUM,
                status=SubscriptionStatus.ACTIVE,
                price_cents=1999,
                entitlements={"games": True, "exercises": True, "assessments": True, "ai_engine": True},
            ),
        ])

        db.commit()

        # Seed games
        games = [
            Game(
                id="star-catcher",
                name="Star Catcher",
                tag="COORDINATION",
                description="A sky full of little discoveries. Move your basket and catch the falling stars.",
                category=GameCategory.COORDINATION,
                icon="✦",
                color="peach",
                min_difficulty=1,
                max_difficulty=10,
                default_duration=60,
                config_schema={
                    "star_spawn_rate": {"min": 0.8, "max": 2.0},
                    "star_speed": {"min": 100, "max": 300},
                    "basket_size": {"min": 80, "max": 160},
                },
            ),
            Game(
                id="orbit-breaker",
                name="Orbit Breaker",
                tag="TIMING & FOCUS",
                description="Keep the comet in orbit. Bounce, aim, and clear a colorful constellation.",
                category=GameCategory.TIMING_FOCUS,
                icon="◒",
                color="lavender",
                min_difficulty=1,
                max_difficulty=10,
                default_duration=60,
                config_schema={
                    "ball_speed": {"min": 150, "max": 400},
                    "brick_rows": {"min": 3, "max": 6},
                    "paddle_size": {"min": 70, "max": 140},
                },
            ),
            Game(
                id="pattern-pairs",
                name="Pattern Pairs",
                tag="PATTERN PLAY",
                description="Two colors, one connection. Find the matching symbols across the board.",
                category=GameCategory.PATTERN_PLAY,
                icon="▧",
                color="mint",
                min_difficulty=1,
                max_difficulty=10,
                default_duration=90,
                config_schema={
                    "grid_size": {"min": 12, "max": 24},
                    "symbol_types": {"min": 4, "max": 8},
                    "reveal_time": {"min": 2.0, "max": 5.0},
                },
            ),
            Game(
                id="cosmic-collector",
                name="Cosmic Collector",
                tag="COORDINATION",
                description="Navigate the nebula and gather stellar crystals before they fade.",
                category=GameCategory.COORDINATION,
                icon="◆",
                color="coral",
                min_difficulty=1,
                max_difficulty=10,
                default_duration=60,
                config_schema={
                    "crystal_spawn_rate": {"min": 0.5, "max": 1.5},
                    "crystal_lifetime": {"min": 3.0, "max": 8.0},
                    "collector_speed": {"min": 200, "max": 500},
                },
            ),
            Game(
                id="nebula-navigator",
                name="Nebula Navigator",
                tag="MAZE TRACKING",
                description="Guide your ship through shifting nebula corridors using steady hands.",
                category=GameCategory.MAZE_TRACKING,
                icon="↗",
                color="indigo",
                min_difficulty=1,
                max_difficulty=10,
                default_duration=90,
                config_schema={
                    "maze_complexity": {"min": 3, "max": 8},
                    "corridor_width": {"min": 30, "max": 80},
                    "drift_speed": {"min": 10, "max": 50},
                },
            ),
            Game(
                id="prism-puzzler",
                name="Prism Puzzler",
                tag="PATTERN PLAY",
                description="Align the prisms to split light into matching color sequences.",
                category=GameCategory.PATTERN_PLAY,
                icon="◇",
                color="amber",
                min_difficulty=1,
                max_difficulty=10,
                default_duration=120,
                config_schema={
                    "prism_count": {"min": 3, "max": 7},
                    "sequence_length": {"min": 3, "max": 6},
                    "rotation_speed": {"min": 30, "max": 120},
                },
            ),
            Game(
                id="aurora-archer",
                name="Aurora Archer",
                tag="AIMING",
                description="Draw your bow and strike shimmering targets in the polar lights.",
                category=GameCategory.AIMING,
                icon="➳",
                color="rose",
                min_difficulty=1,
                max_difficulty=10,
                default_duration=60,
                config_schema={
                    "target_count": {"min": 5, "max": 15},
                    "target_size": {"min": 20, "max": 60},
                    "target_speed": {"min": 50, "max": 200},
                },
            ),
            Game(
                id="galaxy-gardener",
                name="Galaxy Gardener",
                tag="NURTURING",
                description="Plant and tend cosmic flowers across a growing stellar garden.",
                category=GameCategory.NURTURING,
                icon="✿",
                color="emerald",
                min_difficulty=1,
                max_difficulty=10,
                default_duration=120,
                config_schema={
                    "plant_types": {"min": 3, "max": 6},
                    "growth_stages": {"min": 3, "max": 5},
                    "care_actions": {"min": 2, "max": 4},
                },
            ),
            Game(
                id="meteor-matcher",
                name="Meteor Matcher",
                tag="MEMORY",
                description="Remember the meteor shower pattern and recreate it from memory.",
                category=GameCategory.MEMORY,
                icon="☄",
                color="gold",
                min_difficulty=1,
                max_difficulty=10,
                default_duration=90,
                config_schema={
                    "sequence_length": {"min": 4, "max": 10},
                    "display_time": {"min": 2.0, "max": 5.0},
                    "replay_window": {"min": 10.0, "max": 30.0},
                },
            ),
            Game(
                id="stellar-symphony",
                name="Stellar Symphony",
                tag="RHYTHM",
                description="Tap along with the cosmic rhythm as stars pulse in harmony.",
                category=GameCategory.RHYTHM,
                icon="♪",
                color="violet",
                min_difficulty=1,
                max_difficulty=10,
                default_duration=60,
                config_schema={
                    "bpm": {"min": 60, "max": 140},
                    "note_density": {"min": 0.5, "max": 2.0},
                    "pattern_length": {"min": 8, "max": 32},
                },
            ),
        ]
        for game in games:
            existing = db.get(Game, game.id)
            if not existing:
                db.add(game)

        # Seed exercises
        exercises = [
            Exercise(
                id="fusion-trainer",
                name="Fusion Trainer",
                type=ExerciseType.FUSION,
                description="Train binocular fusion with progressively challenging stereograms.",
                instructions="Focus on the central target while maintaining single vision of the surrounding pattern. Press space when fused.",
                target_metric="fusion_time_ms",
                unit="ms",
                min_value=0,
                max_value=5000,
                config_schema={
                    "stereogram_types": ["random_dot", "contour", "letter"],
                    "disparity_range": {"min": 10, "max": 600},
                    "presentation_time": {"min": 1.0, "max": 10.0},
                },
            ),
            Exercise(
                id="stereo-depth",
                name="Stereo Depth Trainer",
                type=ExerciseType.STEREO_DEPTH,
                description="Develop fine stereoacuity through depth discrimination tasks.",
                instructions="Identify which shape appears closer or further. Use arrow keys to select.",
                target_metric="stereo_threshold_arcsec",
                unit="arcsec",
                min_value=10,
                max_value=3000,
                config_schema={
                    "shape_types": ["circle", "square", "diamond"],
                    "disparity_steps": {"min": 10, "max": 200},
                    "staircase_method": "3-down-1-up",
                },
            ),
            Exercise(
                id="suppression-scope",
                name="Suppression Scope",
                type=ExerciseType.SUPPRESSION,
                description="Map and measure suppression scotomas using dichoptic presentation.",
                instructions="Report which targets you see. Some appear to one eye only.",
                target_metric="suppression_area_deg2",
                unit="deg²",
                min_value=0,
                max_value=100,
                config_schema={
                    "grid_size": {"min": 5, "max": 15},
                    "target_contrast": {"min": 0.1, "max": 1.0},
                    "eye_assignment": "randomized",
                },
            ),
            Exercise(
                id="contrast-balancer",
                name="Contrast Balancer",
                type=ExerciseType.CONTRAST,
                description="Balance contrast sensitivity between eyes using adaptive staircase.",
                instructions="Detect the orientation of the grating. Difficulty adjusts automatically.",
                target_metric="contrast_threshold_log",
                unit="logCS",
                min_value=0.0,
                max_value=2.5,
                config_schema={
                    "spatial_frequencies": [0.5, 1, 2, 4, 8, 16],
                    "staircase_method": "QUEST",
                    "trials_per_frequency": {"min": 20, "max": 50},
                },
            ),
            Exercise(
                id="vergence-voyager",
                name="Vergence Voyager",
                type=ExerciseType.VERGENCE,
                description="Train convergence and divergence amplitudes with dynamic targets.",
                instructions="Follow the moving target as it approaches and recedes. Maintain single vision.",
                target_metric="vergence_amplitude_pd",
                unit="Δ",
                min_value=0,
                max_value=40,
                config_schema={
                    "target_types": ["dot", "letter", "picture"],
                    "velocity_range": {"min": 1, "max": 20},
                    "range_cm": {"min": 10, "max": 100},
                },
            ),
            Exercise(
                id="accommodation-explorer",
                name="Accommodation Explorer",
                type=ExerciseType.ACCOMMODATION,
                description="Improve focus flexibility through near-far switching tasks.",
                instructions="Quickly switch focus between near and far targets. Read the letters aloud.",
                target_metric="accommodation_facility_cpm",
                unit="cpm",
                min_value=0,
                max_value=30,
                config_schema={
                    "near_distance_cm": {"min": 15, "max": 40},
                    "far_distance_m": {"min": 3, "max": 6},
                    "switch_interval_s": {"min": 2, "max": 10},
                },
            ),
        ]
        for exercise in exercises:
            existing = db.get(Exercise, exercise.id)
            if not existing:
                db.add(exercise)

        # Seed assessments
        assessments = [
            Assessment(
                id="visual-acuity-etdrs",
                name="ETDRS Visual Acuity",
                type=AssessmentType.VISUAL_ACUITY,
                description="Standardized logMAR visual acuity measurement using ETDRS charts.",
                protocol={
                    "method": "ETDRS",
                    "distance_m": 4,
                    "scoring": "letter-by-letter",
                    "termination": "3 letters missed on a line",
                },
                jspsych_timeline={},
                target_metrics=["logmar", "snellen_equivalent", "letters_correct"],
                requires_clinician=True,
            ),
            Assessment(
                id="contrast-sensitivity-pelli",
                name="Pelli-Robson Contrast Sensitivity",
                type=AssessmentType.CONTRAST_SENSITIVITY,
                description="Letter-based contrast sensitivity measurement.",
                protocol={
                    "method": "Pelli-Robson",
                    "distance_m": 1,
                    "scoring": "letter-by-letter",
                    "trials_per_letter": 1,
                },
                jspsych_timeline={},
                target_metrics=["logcs", "letters_correct"],
                requires_clinician=True,
            ),
            Assessment(
                id="stereoacuity-randot",
                name="Randot Stereoacuity",
                type=AssessmentType.STEREOACUITY,
                description="Graded circle stereoacuity test (Randot).",
                protocol={
                    "method": "Randot",
                    "distance_cm": 40,
                    "disparities_arcsec": [800, 400, 200, 100, 70, 50, 40, 30, 20],
                    "forced_choice": True,
                },
                jspsych_timeline={},
                target_metrics=["threshold_arcsec", "last_correct_disparity"],
                requires_clinician=True,
            ),
            Assessment(
                id="suppression-worth4",
                name="Worth 4-Dot Suppression",
                type=AssessmentType.SUPPRESSION_MAPPING,
                description="Worth 4-dot test for suppression and fusion assessment.",
                protocol={
                    "method": "Worth-4-Dot",
                    "distance_m": 3,
                    "colors": ["red", "green", "white"],
                    "reporting": "verbal",
                },
                jspsych_timeline={},
                target_metrics=["dots_seen", "suppression_present", "fusion_quality"],
                requires_clinician=True,
            ),
            Assessment(
                id="fixation-bcea",
                name="BCEA Fixation Stability",
                type=AssessmentType.FIXATION_STABILITY,
                description="Bivariate Contour Ellipse Area fixation stability measurement.",
                protocol={
                    "method": "BCEA",
                    "duration_s": 30,
                    "sampling_rate_hz": 60,
                    "target_size_deg": 0.5,
                },
                jspsych_timeline={},
                target_metrics=["bcea_68", "bcea_95", "fixation_duration_ms"],
                requires_clinician=True,
            ),
            Assessment(
                id="reading-mnread",
                name="MNREAD Reading Speed",
                type=AssessmentType.READING_SPEED,
                description="MNREAD continuous-text reading acuity and speed.",
                protocol={
                    "method": "MNREAD",
                    "distance_cm": 40,
                    "chart_set": "standard",
                    "scoring": "words_per_minute",
                },
                jspsych_timeline={},
                target_metrics=["reading_speed_wpm", "critical_print_size", "reading_acuity_logmar"],
                requires_clinician=True,
            ),
        ]
        for assessment in assessments:
            existing = db.get(Assessment, assessment.id)
            if not existing:
                db.add(assessment)

        # Seed achievements
        achievements = [
            Achievement(
                id="first_steps",
                name="First Steps",
                description="Complete your first game round",
                category="milestone",
                icon="👣",
                color="mint",
                criteria={"type": "sessions_completed", "threshold": 1},
                xp_reward=50,
                rarity="common",
            ),
            Achievement(
                id="week_warrior",
                name="Week Warrior",
                description="Play 7 days in a row",
                category="streak",
                icon="🔥",
                color="peach",
                criteria={"type": "streak_days", "threshold": 7},
                xp_reward=200,
                rarity="uncommon",
            ),
            Achievement(
                id="century_club",
                name="Century Club",
                description="Complete 100 game rounds",
                category="milestone",
                icon="💯",
                color="gold",
                criteria={"type": "sessions_completed", "threshold": 100},
                xp_reward=500,
                rarity="rare",
            ),
            Achievement(
                id="accuracy_ace",
                name="Accuracy Ace",
                description="Achieve 95% accuracy in a round",
                category="skill",
                icon="🎯",
                color="lavender",
                criteria={"type": "round_accuracy", "threshold": 95},
                xp_reward=150,
                rarity="uncommon",
            ),
            Achievement(
                id="speed_demon",
                name="Speed Demon",
                description="Complete a round in under 30 seconds",
                category="skill",
                icon="⚡",
                color="coral",
                criteria={"type": "round_duration", "threshold": 30, "operator": "<"},
                xp_reward=150,
                rarity="uncommon",
            ),
            Achievement(
                id="game_master",
                name="Game Master",
                description="Play all 10 games at least once",
                category="exploration",
                icon="🏆",
                color="violet",
                criteria={"type": "unique_games_played", "threshold": 10},
                xp_reward=300,
                rarity="rare",
            ),
            Achievement(
                id="exercise_expert",
                name="Exercise Expert",
                description="Complete all 6 vision exercises",
                category="exploration",
                icon="🔬",
                color="indigo",
                criteria={"type": "unique_exercises_completed", "threshold": 6},
                xp_reward=300,
                rarity="rare",
            ),
            Achievement(
                id="assessment_ace",
                name="Assessment Ace",
                description="Complete all 6 experimental assessments",
                category="exploration",
                icon="📊",
                color="emerald",
                criteria={"type": "unique_assessments_completed", "threshold": 6},
                xp_reward=300,
                rarity="rare",
            ),
            Achievement(
                id="night_owl",
                name="Night Owl",
                description="Play after 10 PM",
                category="fun",
                icon="🦉",
                color="amber",
                criteria={"type": "time_of_day", "hour": 22, "operator": ">="},
                xp_reward=50,
                rarity="common",
            ),
            Achievement(
                id="early_bird",
                name="Early Bird",
                description="Play before 7 AM",
                category="fun",
                icon="🐦",
                color="rose",
                criteria={"type": "time_of_day", "hour": 7, "operator": "<"},
                xp_reward=50,
                rarity="common",
            ),
        ]
        for achievement in achievements:
            existing = db.get(Achievement, achievement.id)
            if not existing:
                db.add(achievement)

        # Seed feature flags
        feature_flags = [
            FeatureFlag(
                id="hand_tracking",
                name="Hand Tracking",
                description="Enable MediaPipe hand tracking for gesture control",
                enabled=True,
                rollout_percentage=100,
            ),
            FeatureFlag(
                id="gaze_estimation",
                name="Gaze Estimation",
                description="Enable WebGazer.js experimental gaze tracking",
                enabled=False,
                rollout_percentage=0,
                targeting_rules={"roles": ["clinician", "admin"]},
            ),
            FeatureFlag(
                id="head_position",
                name="Head Position Feedback",
                description="Enable MediaPipe face mesh for head pose estimation",
                enabled=False,
                rollout_percentage=0,
            ),
            FeatureFlag(
                id="adaptive_engine",
                name="Adaptive Difficulty Engine",
                description="Enable explainable AI difficulty adaptation",
                enabled=True,
                rollout_percentage=100,
            ),
            FeatureFlag(
                id="assessments",
                name="Experimental Assessments",
                description="Enable jsPsych-based experimental assessments",
                enabled=True,
                rollout_percentage=100,
                targeting_rules={"plans": ["premium", "clinic", "enterprise"]},
            ),
            FeatureFlag(
                id="research_center",
                name="Research Center",
                description="Enable research protocol builder and data exports",
                enabled=False,
                rollout_percentage=0,
                targeting_rules={"roles": ["clinician", "admin"]},
            ),
            FeatureFlag(
                id="pwa_support",
                name="PWA Support",
                description="Enable Progressive Web App features",
                enabled=True,
                rollout_percentage=100,
            ),
            FeatureFlag(
                id="multi_language",
                name="Multi-language Support",
                description="Enable EN, FR, AR, TR localizations",
                enabled=True,
                rollout_percentage=100,
            ),
        ]
        for flag in feature_flags:
            existing = db.get(FeatureFlag, flag.id)
            if not existing:
                db.add(flag)

        # Default calibration for profiles
        for prof in [profile, second]:
            calibration = Calibration(
                tenant_id=prof.tenant_id,
                profile_id=prof.id,
                name="default",
                red_gain=1.0,
                cyan_gain=1.0,
                gamma=2.2,
                swap_channels=False,
                anaglyph_mode="red-cyan",
                is_default=True,
            )
            db.add(calibration)

        db.commit()
        print("Created five synthetic demo accounts with full AmblyPlay 2.0 data; parent consent is initially off")


if __name__ == "__main__":
    seed()