"""Test configuration.

Integration tests never touch the development database. They create a fresh
``amblyplay_test`` database on the same PostgreSQL server, migrate and seed it, and
point the application at it before ``app`` is imported. Redis uses logical DB 15.
"""

import os
import subprocess
import sys
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

BACKEND = Path(__file__).resolve().parents[1]
load_dotenv(BACKEND.parent / ".env")
TEST_DB = "amblyplay_test"


def _prepare_database() -> None:
    owner = make_url(os.environ["MIGRATION_DATABASE_URL"])
    app = make_url(os.environ["DATABASE_URL"])
    if not TEST_DB.endswith("_test"):  # pragma: no cover - guard against edits
        raise RuntimeError("Refusing to recreate a non-test database")
    admin = create_engine(owner, isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(
            text(
                "SELECT pg_terminate_backend(pid) FROM pg_stat_activity "
                "WHERE datname = :db AND pid <> pg_backend_pid()"
            ),
            {"db": TEST_DB},
        )
        conn.execute(text(f"DROP DATABASE IF EXISTS {TEST_DB}"))
        conn.execute(text(f"CREATE DATABASE {TEST_DB}"))
        conn.execute(text(f"GRANT CONNECT ON DATABASE {TEST_DB} TO {app.username}"))
    admin.dispose()
    test_owner = owner.set(database=TEST_DB)
    schema = create_engine(test_owner, isolation_level="AUTOCOMMIT")
    with schema.connect() as conn:
        conn.execute(text("REVOKE CREATE ON SCHEMA public FROM PUBLIC"))
        conn.execute(text(f"GRANT USAGE ON SCHEMA public TO {app.username}"))
    schema.dispose()
    os.environ["MIGRATION_DATABASE_URL"] = test_owner.render_as_string(hide_password=False)
    os.environ["DATABASE_URL"] = app.set(database=TEST_DB).render_as_string(hide_password=False)
    env = {**os.environ, "SEED_DEMO_HISTORY": "false"}
    for command in (["-m", "alembic", "upgrade", "head"], ["-m", "app.seed"]):
        subprocess.run([sys.executable, *command], cwd=BACKEND, env=env, check=True)


if os.environ.get("MIGRATION_DATABASE_URL") and os.environ.get("DATABASE_URL"):
    _prepare_database()
    redis_url = make_url(os.environ.get("REDIS_URL", "redis://localhost:56379/0"))
    os.environ["REDIS_URL"] = redis_url.set(database="15").render_as_string(hide_password=False)
