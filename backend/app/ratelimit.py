"""Fixed-window rate limiting in Redis, shared by all API workers."""

import redis

from app.config import settings

_LIMIT_SCRIPT = """
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return n
"""
WINDOW_SECONDS = 60

cache = redis.Redis.from_url(settings().redis_url, decode_responses=True, socket_timeout=2)


def hit(key: str) -> int:
    """Count one request against ``key`` in the current window; raises redis.RedisError."""
    count = cache.eval(_LIMIT_SCRIPT, 1, f"limit:{key}", WINDOW_SECONDS)
    if not isinstance(count, int | str | bytes):
        raise redis.RedisError("Invalid limiter response")
    return int(count)
