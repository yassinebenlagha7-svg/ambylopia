import os

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select, text
from sqlalchemy.orm import Session

from app.main import app, cache
from app.models import Consent, ContrastChange, GameSession, Profile, TrainingSettings


@pytest.fixture(scope="session")
def owner_engine():
    url = os.environ.get("MIGRATION_DATABASE_URL")
    if not url:
        pytest.skip("Real PostgreSQL migration credentials not configured")
    engine = create_engine(url)
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    return engine


@pytest.fixture(autouse=True)
def clean_rate_limits():
    # Only this application's limiter keys in the dedicated local Redis database.
    keys = list(cache.scan_iter("limit:*"))
    if keys:
        cache.delete(*keys)


@pytest.fixture
def client():
    with TestClient(app) as client:
        yield client


@pytest.fixture
def login(client):
    def authenticate(username="demo-parent"):
        response = client.post(
            "/api/auth/login",
            json={"username": username, "password": os.environ["DEMO_PASSWORD"]},
            headers={"Origin": "http://localhost:8080"},
        )
        assert response.status_code == 200, response.text
        headers = {"Origin": "http://localhost:8080", "X-CSRF-Token": response.json()["csrf"]}
        client.headers.update(headers)
        return response.json()

    return authenticate


@pytest.fixture
def profile_id(client, login):
    login()
    return client.get("/api/profiles").json()[0]["id"]


def test_health_and_auth(client):
    assert client.get("/api/health").status_code == 200
    assert client.get("/api/ready").status_code == 200
    assert client.get("/api/profiles").status_code == 401


def test_login_origin_password_cookie_logout(client, login):
    assert (
        client.post(
            "/api/auth/login", json={"username": "demo-parent", "password": "incorrect-password"}
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/auth/login",
            json={"username": "demo-parent", "password": "incorrect-password"},
            headers={"Origin": "http://localhost:8080"},
        ).status_code
        == 401
    )
    login()
    assert "ambly_session" in client.cookies
    assert client.get("/api/auth/me").status_code == 200
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/auth/me").status_code == 401


def test_csrf_and_origin(client, profile_id):
    client.headers["X-CSRF-Token"] = "invalid"
    assert (
        client.post(f"/api/profiles/{profile_id}/consent", json={"granted": True}).status_code
        == 403
    )


def test_cross_family_http_and_database(client, login, owner_engine):
    parent = login()
    own = client.get("/api/profiles").json()[0]["id"]
    login("demo-other-parent")
    other = client.get("/api/profiles").json()[0]["id"]
    assert own != other
    assert client.get(f"/api/profiles/{own}/analytics").status_code == 404
    assert client.post(f"/api/profiles/{own}/consent", json={"granted": True}).status_code == 404
    app_engine = create_engine(os.environ["DATABASE_URL"])
    with Session(app_engine) as db:
        assert db.scalars(select(Profile)).all() == []
        db.execute(text("SELECT set_config('app.user_id', :id, true)"), {"id": parent["id"]})
        ids = [p.id for p in db.scalars(select(Profile)).all()]
        assert own in ids and other not in ids
        role = db.execute(
            text("SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user")
        ).one()
        assert role == (False, False)
        db.rollback()
        assert db.scalars(select(Profile)).all() == []
    with Session(owner_engine) as db:
        flags = db.execute(
            text(
                "SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname='profiles'"
            )
        ).one()
        assert flags == (True, True)


def test_child_cannot_change_consent_or_subscribe(client, login):
    login("demo-child")
    rows = client.get("/api/profiles").json()
    assert len(rows) == 1
    assert (
        client.post(f"/api/profiles/{rows[0]['id']}/consent", json={"granted": True}).status_code
        == 403
    )
    assert client.post("/api/subscription", json={"plan": "premium"}).status_code == 403
    assert client.get("/api/admin/overview").status_code == 403
    assert (
        client.post("/api/profiles", json={"nickname": "Sunny Cat", "avatar": "cat"}).status_code
        == 403
    )


def test_clinician_read_only_and_admin_separation(client, login):
    login("demo-clinician")
    rows = client.get("/api/profiles").json()
    assert len(rows) >= 2
    assert client.get(f"/api/profiles/{rows[0]['id']}/analytics").status_code == 200
    assert (
        client.post(
            f"/api/profiles/{rows[0]['id']}/sessions",
            json={"game": "star-catcher", "difficulty": 1},
        ).status_code
        == 403
    )
    login("demo-admin")
    assert client.get("/api/admin/overview").status_code == 200
    assert client.get("/api/profiles").status_code == 403


def test_consent_session_validation_and_idempotency(client, profile_id):
    path = f"/api/profiles/{profile_id}"
    assert client.post(f"{path}/consent", json={"granted": False}).status_code == 200
    assert (
        client.post(f"{path}/sessions", json={"game": "star-catcher", "difficulty": 1}).status_code
        == 403
    )
    client.post(f"{path}/consent", json={"granted": True})
    assert (
        client.post(f"{path}/sessions", json={"game": "other", "difficulty": 1}).status_code == 422
    )
    session = client.post(
        f"{path}/sessions", json={"game": "star-catcher", "difficulty": 2}
    ).json()["id"]
    payload = {
        "hits": 2,
        "attempts": 3,
        "duration_seconds": 1,
        "reaction_ms": 500,
        "status": "completed",
    }
    assert (
        client.post(f"/api/sessions/{session}/finish", json={**payload, "hits": 4}).status_code
        == 422
    )
    assert (
        client.post(
            f"/api/sessions/{session}/finish", json={**payload, "duration_seconds": 299}
        ).status_code
        == 422
    )
    response = client.post(f"/api/sessions/{session}/finish", json=payload)
    assert response.status_code == 200, response.text
    assert response.json()["score"] == 40
    assert client.post(f"/api/sessions/{session}/finish", json=payload).status_code == 200
    assert (
        client.post(f"/api/sessions/{session}/finish", json={**payload, "hits": 1}).status_code
        == 409
    )
    data = client.get(f"{path}/analytics").json()
    assert data["sessions"] >= 1 and 0 <= data["accuracy"] <= 100
    assert len(data["daily"]) == 14
    client.post(f"{path}/consent", json={"granted": False})


def test_revocation_blocks_inflight_save(client, profile_id):
    path = f"/api/profiles/{profile_id}"
    client.post(f"{path}/consent", json={"granted": True})
    sid = client.post(f"{path}/sessions", json={"game": "pattern-pairs", "difficulty": 1}).json()[
        "id"
    ]
    client.post(f"{path}/consent", json={"granted": False})
    assert (
        client.post(
            f"/api/sessions/{sid}/finish",
            json={
                "hits": 0,
                "attempts": 0,
                "duration_seconds": 1,
                "reaction_ms": 0,
                "status": "abandoned",
            },
        ).status_code
        == 403
    )


def test_simulated_plans_export_and_erasure(client, login, owner_engine):
    login()
    assert (
        client.post(
            "/api/subscription", json={"plan": "premium", "simulate_success": False}
        ).status_code
        == 402
    )
    assert client.post("/api/subscription", json={"plan": "premium"}).json()["simulated"] is True
    assert client.delete("/api/subscription").status_code == 204
    assert client.get("/api/subscription").json()["status"] == "cancelled"
    assert client.post("/api/subscription", json={"plan": "basic"}).status_code == 200
    assert (
        client.post(
            "/api/profiles", json={"nickname": "Real child name", "avatar": "fox"}
        ).status_code
        == 422
    )
    response = client.post("/api/profiles", json={"nickname": "Sunny Cat", "avatar": "cat"})
    assert response.status_code == 201, response.text
    pid = response.json()["id"]
    client.post(f"/api/profiles/{pid}/consent", json={"granted": True})
    assert client.get("/api/export").json()["synthetic_only"] is True
    assert client.delete(f"/api/profiles/{pid}").status_code == 204
    assert client.get(f"/api/profiles/{pid}/analytics").status_code == 404
    with Session(owner_engine) as db:
        assert db.get(Profile, pid) is None
        assert db.scalars(select(Consent).where(Consent.profile_id == pid)).all() == []
        assert db.scalars(select(GameSession).where(GameSession.profile_id == pid)).all() == []


def test_login_rate_limit(client):
    for _ in range(10):
        response = client.post(
            "/api/auth/login",
            json={"username": "nobody", "password": "invalid-password"},
            headers={"Origin": "http://localhost:8080"},
        )
        assert response.status_code == 401
    response = client.post(
        "/api/auth/login",
        json={"username": "nobody", "password": "invalid-password"},
        headers={"Origin": "http://localhost:8080"},
    )
    assert response.status_code == 429
    assert response.headers["Retry-After"] == "60"


def test_child_can_play_after_parent_consent(client, login):
    login()
    pid = client.get("/api/profiles").json()[0]["id"]
    client.post(f"/api/profiles/{pid}/consent", json={"granted": True})
    login("demo-child")
    result = client.post(
        f"/api/profiles/{pid}/sessions", json={"game": "orbit-breaker", "difficulty": 1}
    )
    assert result.status_code == 201, result.text
    sid = result.json()["id"]
    response = client.post(
        f"/api/sessions/{sid}/finish",
        json={
            "hits": 0,
            "attempts": 0,
            "duration_seconds": 1,
            "reaction_ms": 0,
            "status": "abandoned",
        },
    )
    assert response.status_code == 200, response.text


def test_rls_rejects_clinician_writes_and_other_tenant_inserts(client, login):
    from sqlalchemy.exc import DBAPIError
    from sqlalchemy.orm.exc import StaleDataError

    from app.models import Membership

    clinician = login("demo-clinician")
    rows = client.get("/api/profiles").json()
    app_engine = create_engine(os.environ["DATABASE_URL"])
    with Session(app_engine) as db:
        db.execute(text("SELECT set_config('app.user_id', :id, true)"), {"id": clinician["id"]})
        profile = db.get(Profile, rows[0]["id"])
        assert profile is not None
        profile.nickname = "Sunny Cat"
        with pytest.raises((DBAPIError, StaleDataError)):
            db.flush()
        db.rollback()
    parent = login("demo-parent")
    login("demo-other-parent")
    other = client.get("/api/profiles").json()[0]["id"]
    with Session(app_engine) as db:
        db.execute(text("SELECT set_config('app.user_id', :id, true)"), {"id": parent["id"]})
        tenant = db.scalar(select(Membership.tenant_id).where(Membership.user_id == parent["id"]))
        db.add(GameSession(tenant_id=tenant, profile_id=other, game="star-catcher", difficulty=1))
        with pytest.raises(DBAPIError):
            db.flush()
        db.rollback()


FINISH = {"hits": 0, "attempts": 0, "duration_seconds": 1, "reaction_ms": 0, "status": "completed"}


def test_metrics_endpoint_is_unlimited_text(client):
    client.get("/api/health")
    response = client.get("/api/metrics")
    assert response.status_code == 200
    assert "amblyplay_requests_total" in response.text
    assert response.headers["X-Content-Type-Options"] == "nosniff"


def test_settings_roles_and_isolation(client, login):
    login()
    pid = client.get("/api/profiles").json()[0]["id"]
    path = f"/api/profiles/{pid}/settings"
    defaults = client.get(path).json()
    assert defaults["fellow_channel"] in {"red", "cyan"} and defaults["camera_features"] is False
    assert client.patch(path, json={}).status_code == 422
    assert client.patch(path, json={"fellow_contrast": 0.01}).status_code == 422
    updated = client.patch(path, json={"daily_minutes_limit": 30, "red_gain": 0.8})
    assert updated.status_code == 200 and updated.json()["daily_minutes_limit"] == 30
    login("demo-clinician")
    assert client.patch(path, json={"fellow_contrast": 0.45}).json()["fellow_contrast"] == 0.45
    assert client.patch(path, json={"camera_features": True}).status_code == 403
    assert client.patch(path, json={"daily_minutes_limit": 60}).status_code == 403
    login("demo-child")
    assert client.get(path).status_code == 200
    assert client.patch(path, json={"fellow_contrast": 1.0}).status_code == 403
    login("demo-other-parent")
    assert client.get(path).status_code == 404
    assert client.patch(path, json={"fellow_contrast": 1.0}).status_code == 404
    login()
    history = client.get(f"/api/profiles/{pid}/analytics").json()["contrast_history"]
    assert history[0]["source"] == "clinician" and history[0]["current"] == 0.45


def test_adaptive_contrast_step_is_applied_and_explained(client, profile_id, owner_engine):
    base = f"/api/profiles/{profile_id}"
    client.post(f"{base}/consent", json={"granted": True})
    client.patch(
        f"{base}/settings",
        json={"contrast_mode": "adaptive", "fellow_contrast": 0.3, "daily_minutes_limit": 60},
    )
    started = client.post(f"{base}/sessions", json={"game": "star-catcher", "difficulty": 1})
    assert started.status_code == 201, started.text
    assert started.json()["settings"]["fellow_contrast"] == 0.3
    sid = started.json()["id"]
    heatmap = {"hits": [18] + [0] * 11, "misses": [0, 2] + [0] * 10}
    result = client.post(
        f"/api/sessions/{sid}/finish",
        json={**FINISH, "hits": 18, "attempts": 20, "heatmap": heatmap},
    )
    assert result.status_code == 200, result.text
    assert result.json()["contrast"]["current"] == 0.4
    assert client.get(f"{base}/settings").json()["fellow_contrast"] == 0.4
    data = client.get(f"{base}/analytics").json()
    assert data["contrast_history"][0]["source"] == "adaptive"
    assert "90%" in data["contrast_history"][0]["reason"]
    assert data["heatmap"]["cells"][0]["hits"] >= 18
    with Session(owner_engine) as db:
        stored = db.get(GameSession, sid)
        assert stored is not None and stored.fellow_contrast == 0.3
        changes = db.scalars(select(ContrastChange).where(ContrastChange.session_id == sid)).all()
        assert len(changes) == 1
    client.patch(f"{base}/settings", json={"contrast_mode": "manual"})
    sid = client.post(f"{base}/sessions", json={"game": "glow-finder", "difficulty": 1}).json()[
        "id"
    ]
    result = client.post(
        f"/api/sessions/{sid}/finish",
        json={**FINISH, "hits": 20, "attempts": 20, "metrics": {"contrast_threshold": 0.2}},
    )
    assert result.json()["contrast"] is None
    assert client.get(f"{base}/settings").json()["fellow_contrast"] == 0.4


def test_engagement_requires_parent_camera_permission(client, profile_id):
    base = f"/api/profiles/{profile_id}"
    client.post(f"{base}/consent", json={"granted": True})
    client.patch(f"{base}/settings", json={"camera_features": False})
    engagement = {
        "face_present_ratio": 0.92,
        "too_close_ratio": 0.05,
        "median_distance_cm": 58,
        "auto_pauses": 1,
        "samples": 300,
    }
    sid = client.post(f"{base}/sessions", json={"game": "comet-tracker", "difficulty": 1}).json()[
        "id"
    ]
    payload = {**FINISH, "status": "abandoned", "engagement": engagement}
    assert client.post(f"/api/sessions/{sid}/finish", json=payload).status_code == 403
    client.patch(f"{base}/settings", json={"camera_features": True})
    assert client.post(f"/api/sessions/{sid}/finish", json=payload).status_code == 200
    client.patch(f"{base}/settings", json={"camera_features": False})


def test_daily_play_limit_blocks_new_rounds(client, login, owner_engine):
    login("demo-other-parent")
    pid = client.get("/api/profiles").json()[0]["id"]
    base = f"/api/profiles/{pid}"
    client.post(f"{base}/consent", json={"granted": True})
    client.patch(f"{base}/settings", json={"daily_minutes_limit": 5})
    with Session(owner_engine) as db:
        profile = db.get(Profile, pid)
        assert profile is not None
        db.add(
            GameSession(
                tenant_id=profile.tenant_id,
                profile_id=pid,
                game="star-catcher",
                difficulty=1,
                duration_seconds=300,
                status="completed",
            )
        )
        db.commit()
    blocked = client.post(f"{base}/sessions", json={"game": "star-catcher", "difficulty": 1})
    assert blocked.status_code == 409 and "Today's play time" in blocked.json()["detail"]
    client.patch(f"{base}/settings", json={"daily_minutes_limit": 60})
    assert (
        client.post(f"{base}/sessions", json={"game": "star-catcher", "difficulty": 1}).status_code
        == 201
    )


def test_training_tables_enforce_rls(client, login):
    parent = login()
    own = client.get("/api/profiles").json()[0]["id"]
    other_parent = login("demo-other-parent")
    other = client.get("/api/profiles").json()[0]["id"]
    app_engine = create_engine(os.environ["DATABASE_URL"])
    with Session(app_engine) as db:
        assert db.scalars(select(TrainingSettings)).all() == []
        db.execute(text("SELECT set_config('app.user_id', :id, true)"), {"id": parent["id"]})
        visible = {row.profile_id for row in db.scalars(select(TrainingSettings)).all()}
        assert own in visible and other not in visible
        db.rollback()
    with Session(app_engine) as db:
        db.execute(text("SELECT set_config('app.user_id', :id, true)"), {"id": other_parent["id"]})
        hidden = db.get(TrainingSettings, own)
        assert hidden is None
        db.rollback()


def test_erasure_removes_training_data(client, login, owner_engine):
    login()
    pid = client.post("/api/profiles", json={"nickname": "Milo Bear", "avatar": "bear"}).json()[
        "id"
    ]
    client.patch(f"/api/profiles/{pid}/settings", json={"fellow_contrast": 0.6})
    export = client.get("/api/export").json()
    assert any(
        p["id"] == pid and p["settings"]["fellow_contrast"] == 0.6 for p in export["profiles"]
    )
    assert client.delete(f"/api/profiles/{pid}").status_code == 204
    with Session(owner_engine) as db:
        assert db.get(TrainingSettings, pid) is None
        assert (
            db.scalars(select(ContrastChange).where(ContrastChange.profile_id == pid)).all() == []
        )


def test_request_body_cap_and_chunked_bodies(client, login):
    login()
    big = {"nickname": "x" * 20_000}
    response = client.post("/api/profiles", json=big)
    assert response.status_code == 413

    def chunks():
        yield b'{"nickname": "Milo Bear"}'

    response = client.post(
        "/api/profiles", content=chunks(), headers={"Content-Type": "application/json"}
    )
    assert response.status_code == 411


def test_expired_session_is_rejected(client, login, owner_engine):
    login()
    assert client.get("/api/auth/me").status_code == 200
    with owner_engine.begin() as connection:
        connection.execute(
            text("UPDATE auth_sessions SET expires_at = now() - interval '1 minute'")
        )
    assert client.get("/api/auth/me").status_code == 401


ORIGIN = {"Origin": "http://localhost:8080"}


def _register(client, username, password="a-long-test-password", **extra):
    version = client.get("/api/auth/config").json()["privacy_version"]
    body = {
        "username": username,
        "password": password,
        "privacy_version": version,
        "accept_privacy": True,
    }
    body.update(extra)
    return client.post("/api/auth/register", json=body, headers=ORIGIN)


def test_parent_registration_creates_isolated_family(client):
    config = client.get("/api/auth/config").json()
    assert config["registration"] is True
    response = _register(client, "new_parent_1")
    assert response.status_code == 201, response.text
    me = response.json()
    assert me["role"] == "parent"
    client.headers.update({**ORIGIN, "X-CSRF-Token": me["csrf"]})
    # A brand-new family: no profiles, and the demo family's child is invisible.
    assert client.get("/api/profiles").json() == []
    created = client.post("/api/profiles", json={"nickname": "Milo Bear", "avatar": "bear"})
    assert created.status_code == 201, created.text
    assert [p["nickname"] for p in client.get("/api/profiles").json()] == ["Milo Bear"]
    assert client.get("/api/subscription").json()["plan"] == "basic"
    # The new account can sign in again with its password.
    client.post("/api/auth/logout")
    again = client.post(
        "/api/auth/login",
        json={"username": "new_parent_1", "password": "a-long-test-password"},
        headers=ORIGIN,
    )
    assert again.status_code == 200


def test_registration_rejections(client):
    assert _register(client, "taken_name").status_code == 201
    client.cookies.clear()
    assert _register(client, "taken_name").status_code == 409
    assert _register(client, "demo-parent2").status_code == 422
    assert _register(client, "Bad Name").status_code == 422
    assert _register(client, "shortpw", password="short").status_code == 422
    assert _register(client, "pwuser", password="pwuser-secret-123").status_code == 422
    assert _register(client, "noaccept", accept_privacy=False).status_code == 422
    assert _register(client, "oldnotice", privacy_version="1999-01-01").status_code == 409
    no_origin = client.post(
        "/api/auth/register",
        json={
            "username": "no_origin",
            "password": "a-long-test-password",
            "privacy_version": "x",
            "accept_privacy": True,
        },
    )
    assert no_origin.status_code == 403


def test_runtime_role_can_only_register_parents_through_the_function(owner_engine):
    app_engine = create_engine(os.environ["DATABASE_URL"])
    with app_engine.connect() as connection:
        with pytest.raises(Exception, match="permission denied"):
            connection.execute(
                text(
                    "INSERT INTO users (id, username, password_hash, role, enabled) "
                    "VALUES ('x', 'sneaky_admin', 'h', 'admin', true)"
                )
            )
        connection.rollback()
        with pytest.raises(Exception, match="invalid password hash"):
            connection.execute(text("SELECT register_parent('plainpw', 'not-a-hash', 'v')"))
        connection.rollback()
    with owner_engine.connect() as connection:
        roles = connection.execute(
            text("SELECT DISTINCT role FROM users WHERE created_at IS NOT NULL")
        ).scalars()
        assert set(roles) <= {"parent"}


def test_registration_shares_the_strict_login_rate_limit(client):
    statuses = [_register(client, f"flood_{i}").status_code for i in range(11)]
    assert statuses[-1] == 429


def test_parent_can_delete_own_account_after_erasing_profiles(client, owner_engine):
    me = _register(client, "leaving_parent").json()
    client.headers.update({**ORIGIN, "X-CSRF-Token": me["csrf"]})
    profile = client.post("/api/profiles", json={"nickname": "Luna Owl", "avatar": "owl"}).json()
    password = {"password": "a-long-test-password"}
    assert client.post("/api/auth/delete-account", json=password).status_code == 409
    assert client.delete(f"/api/profiles/{profile['id']}").status_code == 204
    wrong = client.post("/api/auth/delete-account", json={"password": "wrong-password-1"})
    assert wrong.status_code == 401
    assert client.post("/api/auth/delete-account", json=password).status_code == 204
    with owner_engine.connect() as connection:
        left = connection.execute(
            text("SELECT count(*) FROM users WHERE username = 'leaving_parent'")
        ).scalar()
        memberships = connection.execute(
            text("SELECT count(*) FROM memberships WHERE user_id = :id"), {"id": me["id"]}
        ).scalar()
    assert (left, memberships) == (0, 0)
    relogin = client.post(
        "/api/auth/login",
        json={"username": "leaving_parent", "password": "a-long-test-password"},
        headers=ORIGIN,
    )
    assert relogin.status_code == 401
    client.cookies.clear()
    assert _register(client, "leaving_parent").status_code == 201  # name is free again


def test_demo_and_non_parent_accounts_cannot_be_deleted(client, login):
    login("demo-parent")
    body = {"password": os.environ["DEMO_PASSWORD"]}
    assert client.post("/api/auth/delete-account", json=body).status_code == 403
    login("demo-clinician")
    assert client.post("/api/auth/delete-account", json=body).status_code == 403
