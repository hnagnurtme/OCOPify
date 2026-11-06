import hashlib
import hmac
import time
from urllib.parse import parse_qsl, quote

import redis.asyncio as aioredis
from fastapi import HTTPException, Request

from app.core.config import settings

MAX_SKEW_SECONDS = 60

_redis_client: aioredis.Redis | None = None


def get_redis_client() -> aioredis.Redis:
    global _redis_client
    if _redis_client is None:
        _redis_client = aioredis.from_url(settings.REDIS_URL, decode_responses=True)
    return _redis_client


def _canonical_query(request: Request) -> str:
    """Sort query by key and URL-encode, strictly matching the NestJS client."""
    pairs = sorted(parse_qsl(request.url.query, keep_blank_values=True))
    return "&".join(f"{quote(k, safe='')}={quote(v, safe='')}" for k, v in pairs)


async def verify_hmac_signature(request: Request) -> None:
    timestamp_str = request.headers.get("X-Timestamp")
    nonce = request.headers.get("X-Nonce")
    signature = request.headers.get("X-Signature")

    if not timestamp_str or not nonce or not signature:
        raise HTTPException(status_code=401, detail="Missing HMAC authentication headers")

    # STEP 1: Verify signature FIRST using constant-time comparison
    body_bytes = await request.body()
    body_hash = hashlib.sha256(body_bytes).hexdigest()

    canonical = "\n".join(
        [
            request.method.upper(),
            request.url.path,
            _canonical_query(request),
            timestamp_str,
            nonce,
            body_hash,
        ]
    )

    expected_sig = hmac.new(
        settings.INTERNAL_HMAC_SECRET.encode("utf-8"),
        canonical.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    if not hmac.compare_digest(expected_sig, signature):
        raise HTTPException(status_code=403, detail="Invalid HMAC signature (data tampered)")

    # STEP 2: Anti-Replay Timestamp Check
    try:
        req_time = int(timestamp_str)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid timestamp format")

    if abs(time.time() - req_time) > MAX_SKEW_SECONDS:
        raise HTTPException(
            status_code=401,
            detail=f"Request expired (anti-replay window: {MAX_SKEW_SECONDS}s)",
        )

    # STEP 3: Anti-Duplicate Claim Nonce AFTER signature verification
    try:
        redis_client = get_redis_client()
        claimed = await redis_client.set(f"ai_nonce:{nonce}", "1", ex=MAX_SKEW_SECONDS, nx=True)
        if not claimed:
            raise HTTPException(status_code=401, detail="Duplicate request detected (nonce used)")
    except (ConnectionError, aioredis.RedisError) as e:
        # If redis is unreachable in dev/test, raise 503 or allow if explicitly testing
        raise HTTPException(status_code=503, detail=f"Redis service unavailable: {e}") from e
