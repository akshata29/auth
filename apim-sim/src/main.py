"""
APIM Simulation Service — ABC Auth Demo
========================================
Simulates the Azure APIM Self-Hosted Gateway behaviour locally.

Enforcement pipeline on every request:
  1. Extract user identity from oauth2-proxy-injected headers or Bearer token
  2. Decode JWT claims (user_tier, sub, email)
  3. Fetch account claims from Accounts API
  4. Generate short-lived AuthZ JWT containing account claims
  5. Call OPA for policy decision (fail-closed)
  6. Apply per-user rate limiting (Redis sliding window, keyed by user_id)
  7. Inject x-user-* headers and x-authz-token
  8. Reverse-proxy authenticated request to Domain API

Session info endpoints:
  GET /session-api/info      — current user context + token state
  GET /session-api/accounts  — accounts list for logged-in user
  GET /health                — liveness probe
"""

import json
import os
import time
from typing import Optional

import httpx
import jwt as pyjwt
import redis.asyncio as aioredis
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response

# ── Configuration ─────────────────────────────────────────────────────────────
OPA_URL          = os.getenv("OPA_URL",          "http://abc-opa:8181/v1/data/abc_authz/allow")
ACCOUNTS_API_URL = os.getenv("ACCOUNTS_API_URL", "http://abc-accounts-api:8000")
DOMAIN_API_URL   = os.getenv("DOMAIN_API_URL",   "http://abc-domain-api:8002")
PORTAL_API_URL   = os.getenv("PORTAL_API_URL",   "http://abc-portal-api:8004")
AUTHZ_SIGNING_KEY= os.getenv("AUTHZ_SIGNING_KEY", "dev-authz-key-change-in-production")
REDIS_URL        = os.getenv("REDIS_URL",         "redis://abc-valkey:6379")

# Rate limits per tier (requests / 60-second window). None = unlimited.
RATE_LIMITS: dict[str, Optional[int]] = {
    "basic":   20,
    "premium": 100,
    "admin":   None,
    "m2m":     500,
}

# Paths that bypass all APIM enforcement
PUBLIC_PATHS = {"/health", "/api/health", "/portal-api/health"}

app = FastAPI(title="ABC APIM Simulation", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_headers=["*"], allow_methods=["*"])

redis_client: Optional[aioredis.Redis] = None


@app.on_event("startup")
async def startup():
    global redis_client
    redis_client = await aioredis.from_url(REDIS_URL, decode_responses=True)


# ── JWT helpers ───────────────────────────────────────────────────────────────

def decode_jwt_claims(token: str) -> dict:
    """Decode JWT without signature verification (signature already verified upstream)."""
    try:
        return pyjwt.decode(token, options={"verify_signature": False})
    except Exception:
        return {}


def make_authz_jwt(user_id: str, user_email: str, user_tier: str, accounts: list[str]) -> str:
    """
    Generate a short-lived AuthZ JWT containing account claims.
    Equivalent to the APIM C# policy expression that builds and signs a JWT.
    In production sign with RSA — here we use HS256 for demo simplicity.
    """
    now = int(time.time())
    payload = {
        "iss":       "abc-apim",
        "sub":       user_id,
        "email":     user_email,
        "user_tier": user_tier,
        "accounts":  accounts,
        "iat":       now,
        "exp":       now + 900,   # 15-minute TTL
    }
    return pyjwt.encode(payload, AUTHZ_SIGNING_KEY, algorithm="HS256")


# ── OPA enforcement (fail-closed) ────────────────────────────────────────────

async def check_opa(path: str, method: str, user_id: str,
                    user_tier: str, accounts: list[str]) -> bool:
    """
    Returns True if OPA allows the request.
    Fail-closed: any error (timeout, 5xx, unreachable) returns False.
    """
    payload = {
        "input": {
            "path":      path,
            "method":    method,
            "user_id":   user_id,
            "user_tier": user_tier,
            "accounts":  accounts,
        }
    }
    try:
        async with httpx.AsyncClient(timeout=2.0) as client:
            resp = await client.post(OPA_URL, json=payload)
        if resp.status_code != 200:
            return False   # server error → deny
        return resp.json().get("result", False)
    except Exception:
        return False       # unreachable → deny


# ── Rate limiting (Redis sliding window) ─────────────────────────────────────

async def check_rate_limit(user_id: str, tier: str) -> tuple[bool, int]:
    """
    Returns (allowed, remaining_calls).
    Uses a Redis sorted-set sliding window keyed by user_id.
    """
    limit = RATE_LIMITS.get(tier)
    if limit is None:
        return True, 9999   # admin / unlimited

    window = 60.0
    key = f"ratelimit:{user_id}"
    now = time.time()
    window_start = now - window

    async with redis_client.pipeline(transaction=True) as pipe:
        pipe.zremrangebyscore(key, 0, window_start)
        pipe.zcard(key)
        pipe.zadd(key, {str(now): now})
        pipe.expire(key, int(window) + 1)
        results = await pipe.execute()

    count_before = results[1]
    if count_before >= limit:
        return False, 0
    return True, max(0, limit - count_before - 1)


# ── Middleware: full APIM enforcement pipeline ────────────────────────────────

@app.middleware("http")
async def apim_gateway(request: Request, call_next):
    path = request.url.path

    # ── Health / public bypass ────────────────────────────────────────────
    if path in PUBLIC_PATHS:
        return await call_next(request)

    # ── 1. Extract user identity ─────────────────────────────────────────
    # oauth2-proxy injects these after validating the browser session cookie.
    user_id    = request.headers.get("x-auth-request-user", "")
    user_email = request.headers.get("x-auth-request-email", "")
    raw_token  = request.headers.get("x-auth-request-access-token", "")

    # Fallback: Bearer token in Authorization header (M2M / Genesys flows)
    if not user_id:
        auth = request.headers.get("authorization", "")
        if auth.startswith("Bearer "):
            raw_token = auth[7:]
            claims = decode_jwt_claims(raw_token)
            user_id    = claims.get("sub", claims.get("client_id", ""))
            user_email = claims.get("email", "")

    if not user_id:
        return JSONResponse(
            status_code=401,
            content={"statusCode": 401, "message": "Unauthorized — no identity token",
                     "enforced_by": "APIM"},
        )

    # ── 2. Decode JWT claims ─────────────────────────────────────────────
    claims     = decode_jwt_claims(raw_token) if raw_token else {}
    user_tier  = claims.get("user_tier", "basic")
    # Prefer preferred_username (e.g. "abc.user1") over the opaque sub UUID so
    # the accounts-api lookup and all display/audit maps resolve correctly.
    preferred_username = claims.get("preferred_username", "")
    if preferred_username:
        user_id = preferred_username

    # ── 3. Fetch account claims from Accounts API ────────────────────────
    accounts: list[str] = []
    try:
        async with httpx.AsyncClient(timeout=2.0) as client:
            acc_resp = await client.get(f"{ACCOUNTS_API_URL}/accounts/{user_id}")
        if acc_resp.status_code == 200:
            accounts = acc_resp.json().get("accounts", [])
    except Exception:
        accounts = []

    # ── 4. Generate AuthZ JWT with account claims ────────────────────────
    authz_token = make_authz_jwt(user_id, user_email, user_tier, accounts)

    # ── 5. Session info endpoint (bypass OPA / proxy) ────────────────────
    if path == "/session-api/info":
        authz_claims = decode_jwt_claims(authz_token)
        return JSONResponse({
            "user_id":     user_id,
            "user_email":  user_email,
            "user_tier":   user_tier,
            "accounts":    accounts,
            "authz_token": authz_token,
            "authz_exp":   authz_claims.get("exp"),
            "gateway":     "apim-sim",
        })

    if path == "/session-api/accounts":
        return JSONResponse({"user_id": user_id, "accounts": accounts})

    # ── 6. OPA policy check ──────────────────────────────────────────────
    opa_allowed = await check_opa(path, request.method, user_id, user_tier, accounts)
    if not opa_allowed:
        return JSONResponse(
            status_code=403,
            content={
                "statusCode":  403,
                "message":     "Access denied — OPA policy rejected",
                "enforced_by": "OPA",
                "path":        path,
                "user_tier":   user_tier,
            },
        )

    # ── 7. Rate limiting ──────────────────────────────────────────────────
    allowed, remaining = await check_rate_limit(user_id, user_tier)
    if not allowed:
        return JSONResponse(
            status_code=429,
            content={
                "statusCode":  429,
                "message":     "Rate limit exceeded",
                "enforced_by": "APIM",
                "retry_after": 60,
            },
            headers={"Retry-After": "60", "X-Rate-Limit-Remaining": "0"},
        )

    # ── 8. Build enriched header set and proxy to Domain API ─────────────
    headers = {
        k: v for k, v in request.headers.items()
        if k.lower() not in {
            "host",
            "x-auth-request-user",
            "x-auth-request-email",
            "x-auth-request-access-token",
            "authorization",
        }
    }
    headers.update({
        "x-user-id":               user_id,
        "x-user-email":            user_email,
        "x-user-tier":             user_tier,
        "x-authz-token":           authz_token,
        "x-accounts":              json.dumps(accounts),
        "x-gateway":               "apim-sim",
        "x-authenticated-user":    user_id,
        "x-rate-limit-remaining":  str(remaining),
    })

    # Path-based routing: portal-api requests go to the Portal API service,
    # everything else goes to the Domain API (legacy + demo endpoints).
    target = PORTAL_API_URL if path.startswith("/portal-api/") else DOMAIN_API_URL
    url = f"{target}{path}"
    if request.url.query:
        url += f"?{request.url.query}"

    body = await request.body()

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            backend_resp = await client.request(
                method=request.method,
                url=url,
                headers=headers,
                content=body,
            )
    except httpx.ConnectError:
        return JSONResponse(
            status_code=502,
            content={"statusCode": 502, "message": "Backend service unavailable"},
        )

    return Response(
        content=backend_resp.content,
        status_code=backend_resp.status_code,
        headers={
            k: v for k, v in backend_resp.headers.items()
            if k.lower() not in {"transfer-encoding", "content-encoding"}
        },
        media_type=backend_resp.headers.get("content-type"),
    )


@app.get("/health")
async def health():
    return {"status": "ok", "service": "apim-sim", "opa_url": OPA_URL}
