import os

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select, text
from sqlalchemy.orm import Session

from app.main import app, cache
from app.models import Consent, GameSession, Profile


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
    assert len(data["daily"]) == 7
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
