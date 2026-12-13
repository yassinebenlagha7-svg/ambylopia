"""AmblyPlay API: application assembly, cross-cutting middleware and metrics."""

import json
import logging
import secrets
import time
from collections import defaultdict

import redis
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, PlainTextResponse, Response
from starlette.concurrency import run_in_threadpool

from app import ratelimit
from app.config import settings
from app.routers import admin, auth, family, health, profiles, sessions

app = FastAPI(
    title="AmblyPlay API",
    version="2.0.0",
    description="Research demonstrator for dichoptic amblyopia training games. "
    "Synthetic data only; not a medical device.",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    redoc_url=None,
    swagger_ui_oauth2_redirect_url=None,
)
for module in (health, auth, profiles, sessions, family, admin):
    app.include_router(module.router)

# Re-exported for tests that clear limiter keys.
cache = ratelimit.cache
logger = logging.getLogger("amblyplay")
logging.basicConfig(level=settings().log_level, format="%(message)s")

UNLIMITED_PATHS = {"/api/health", "/api/ready", "/api/metrics"}
SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
}
LATENCY_BUCKETS = (0.01, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5)
_requests: defaultdict[tuple[str, str, int], int] = defaultdict(int)
_latency: defaultdict[str, list[float]] = defaultdict(lambda: [0.0] * (len(LATENCY_BUCKETS) + 2))


def _route_template(request: Request) -> str:
    route = request.scope.get("route")
    return getattr(route, "path", "unmatched")


def _limited(request: Request) -> JSONResponse | None:
    peer = request.client.host if request.client else "unknown"
    login = request.url.path in {"/api/auth/login", "/api/auth/register"}
    try:
        count = ratelimit.hit(f"{'login' if login else 'api'}:{peer}")
    except redis.RedisError:
        return JSONResponse({"detail": "Service temporarily unavailable"}, status_code=503)
    limit = settings().login_rate_limit if login else settings().rate_limit
    if count > limit:
        return JSONResponse(
            {"detail": "Please wait before trying again"},
            status_code=429,
            headers={"Retry-After": str(ratelimit.WINDOW_SECONDS)},
        )
    return None


@app.middleware("http")
async def guard(request: Request, call_next):
    started = time.perf_counter()
    request_id = secrets.token_hex(8)
    length = request.headers.get("content-length", "0")
    if "chunked" in request.headers.get("transfer-encoding", "").lower():
        # Bodies must declare their length so the size cap below cannot be bypassed.
        response: Response = JSONResponse({"detail": "Length required"}, status_code=411)
    elif not length.isdigit() or int(length) > settings().max_body_bytes:
        response = JSONResponse({"detail": "Request too large"}, status_code=413)
    elif request.url.path not in UNLIMITED_PATHS and (
        limited := await run_in_threadpool(_limited, request)
    ):
        response = limited
    else:
        try:
            response = await call_next(request)
        except Exception:
            logger.exception(json.dumps({"request_id": request_id, "event": "request_failed"}))
            response = JSONResponse(
                {"detail": "Unexpected server error", "request_id": request_id}, status_code=500
            )
    response.headers.update({"X-Request-ID": request_id, **SECURITY_HEADERS})
    elapsed = time.perf_counter() - started
    route = _route_template(request)
    status = response.status_code
    _requests[(request.method, route, status)] += 1
    buckets = _latency[route]
    for i, bound in enumerate(LATENCY_BUCKETS):
        if elapsed <= bound:
            buckets[i] += 1
    buckets[-2] += 1
    buckets[-1] += elapsed
    logger.info(
        json.dumps(
            {
                "request_id": request_id,
                "method": request.method,
                "route": route,
                "status": status,
                "duration_ms": round(elapsed * 1000, 2),
            }
        )
    )
    return response


@app.get("/api/metrics", include_in_schema=False)
def metrics() -> PlainTextResponse:
    """Prometheus text exposition for this worker. Blocked at the public proxy."""
    lines = [
        "# TYPE amblyplay_requests_total counter",
        *(
            f'amblyplay_requests_total{{method="{m}",route="{r}",status="{s}"}} {n}'
            for (m, r, s), n in sorted(_requests.items())
        ),
        "# TYPE amblyplay_request_duration_seconds histogram",
    ]
    for route, buckets in sorted(_latency.items()):
        for bound, count in zip(LATENCY_BUCKETS, buckets, strict=False):
            lines.append(
                f'amblyplay_request_duration_seconds_bucket{{route="{route}",le="{bound}"}} {count}'
            )
        total = int(buckets[-2])
        lines += [
            f'amblyplay_request_duration_seconds_bucket{{route="{route}",le="+Inf"}} {total}',
            f'amblyplay_request_duration_seconds_count{{route="{route}"}} {total}',
            f'amblyplay_request_duration_seconds_sum{{route="{route}"}} {buckets[-1]:.6f}',
        ]
    return PlainTextResponse("\n".join(lines) + "\n", media_type="text/plain; version=0.0.4")
