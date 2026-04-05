/**
 * SettingsPage.jsx — Policy Registry
 *
 * Read-only reference panel showing all security policies and enforcement
 * stages deployed in the ABC AuthStack. Adapted from the Agent Registry
 * pattern: instead of AI agents, displays OPA Rego rules and APIM pipeline
 * stages as the "policy units" of this security architecture.
 */

import { useState } from 'react'
import {
  Box, Card, CardContent, Chip, Divider, IconButton,
  InputAdornment, Stack, TextField, Typography,
} from '@mui/material'
import LockIcon            from '@mui/icons-material/Lock'
import SearchIcon          from '@mui/icons-material/Search'
import GavelIcon           from '@mui/icons-material/Gavel'
import ShieldIcon          from '@mui/icons-material/Shield'
import PolicyIcon          from '@mui/icons-material/Policy'
import SecurityIcon        from '@mui/icons-material/Security'
import ApiIcon             from '@mui/icons-material/Api'
import SpeedIcon           from '@mui/icons-material/Speed'
import AccountBalanceIcon  from '@mui/icons-material/AccountBalance'
import ManageAccountsIcon  from '@mui/icons-material/ManageAccounts'
import VerifiedUserIcon    from '@mui/icons-material/VerifiedUser'
import StorageIcon         from '@mui/icons-material/Storage'
import TokenIcon           from '@mui/icons-material/Token'

// ── Policy categories ──────────────────────────────────────────────────────────
const CATEGORIES = {
  opa_domain:   { label: 'OPA · Domain API Rules',     color: '#4ade80', bg: '#052010' },
  opa_portal:   { label: 'OPA · Portal API Rules',     color: '#34d399', bg: '#031812' },
  apim_pipeline:{ label: 'APIM · Enforcement Pipeline', color: '#60a5fa', bg: '#0b1a2e' },
  rate_limit:   { label: 'APIM · Rate Limits',          color: '#fb923c', bg: '#1a0a00' },
}

// ── Policy definitions ─────────────────────────────────────────────────────────
// OPA Rules derived from docker/opa/policies/abc_authz.rego
// APIM Stages derived from apim-sim/src/main.py and apim-policies/

const POLICIES = [
  // ── OPA Domain API Rules ──
  {
    id: 'opa_rule_01',
    name: 'Public Health Bypass',
    category: 'opa_domain',
    scope: 'Global',
    failsafe: 'Allow',
    icon: VerifiedUserIcon,
    purpose: 'Allows requests to /api/health and /health without any authentication or authorization. These health-probe endpoints must be reachable by Docker healthcheck commands and load balancer probes without credentials.',
    policyText: `package abc_authz
import future.keywords.if
import future.keywords.in

# ── Rule 1: Public health endpoints ─────────────────────────
default allow := false

allow if {
    input.path in {"/api/health", "/health"}
}

# No auth required. Any caller (healthcheck, LB probe) can reach these.`,
    enforcedBy: 'OPA 0.63.0',
    file: 'docker/opa/policies/abc_authz.rego',
    httpMethods: ['GET'],
    paths: ['/api/health', '/health'],
  },
  {
    id: 'opa_rule_02',
    name: 'Session Info — Any Auth User',
    category: 'opa_domain',
    scope: 'Session',
    failsafe: 'Deny',
    icon: TokenIcon,
    purpose: 'Allows any authenticated user (user_id != "") to call /session-api/info. This endpoint returns the current user context without going through OPA enforcement — APIM handles it directly. The OPA rule exists to allow APIM to document and test the access pattern.',
    policyText: `# ── Rule 2: Session info ────────────────────────────────────
allow if {
    input.path == "/session-api/info"
    input.user_id != ""
}
# Any authenticated user can retrieve their session context.
# APIM handles /session-api/info before calling OPA normally;
# this rule documents the expected access pattern.`,
    enforcedBy: 'OPA 0.63.0',
    file: 'docker/opa/policies/abc_authz.rego',
    httpMethods: ['GET'],
    paths: ['/session-api/info'],
  },
  {
    id: 'opa_rule_03',
    name: 'User Profile — Any Auth User',
    category: 'opa_domain',
    scope: 'Profile',
    failsafe: 'Deny',
    icon: ManageAccountsIcon,
    purpose: 'Allows any authenticated user to GET their own user profile at /api/profile. No tier restriction or account ownership check is required — the profile returns only information belonging to the requesting user.',
    policyText: `# ── Rule 3: User profile ────────────────────────────────────
allow if {
    input.method == "GET"
    input.path == "/api/profile"
    input.user_id != ""
}
# Profile contains only the requesting user's own data.
# user_id is validated by oauth2-proxy before APIM receives the request.`,
    enforcedBy: 'OPA 0.63.0',
    file: 'docker/opa/policies/abc_authz.rego',
    httpMethods: ['GET'],
    paths: ['/api/profile'],
  },
  {
    id: 'opa_rule_04',
    name: 'Account Detail — Ownership Check',
    category: 'opa_domain',
    scope: 'Account',
    failsafe: 'Deny',
    icon: AccountBalanceIcon,
    purpose: 'The most critical security rule. Allows access to /api/accounts/{id} and /api/accounts/{id}/transfer ONLY if the account ID extracted from the URL path is present in the user\'s accounts claim. This is the primary account-level isolation enforcement that prevents cross-customer data access.',
    policyText: `# ── Rule 4: Account access — ownership required ──────────────
allow if {
    input.method in {"GET", "POST"}
    startswith(input.path, "/api/accounts/")
    account_id := account_from_path(input.path)
    account_id in input.accounts
}

# Helper: extract account ID from /api/accounts/{id} or /api/transactions/{id}
account_from_path(path) := account_id if {
    parts := split(path, "/")
    count(parts) >= 4
    account_id := parts[3]
    startswith(account_id, "ACC")
}
# Critical: account_id extracted from URL must be in JWT claims.
# abc.user1 cannot access ACC002001 even by guessing the ID.`,
    enforcedBy: 'OPA 0.63.0',
    file: 'docker/opa/policies/abc_authz.rego',
    httpMethods: ['GET', 'POST'],
    paths: ['/api/accounts/{id}', '/api/accounts/{id}/transfer'],
  },
  {
    id: 'opa_rule_05',
    name: 'Account List — Any Auth User',
    category: 'opa_domain',
    scope: 'Account',
    failsafe: 'Deny',
    icon: AccountBalanceIcon,
    purpose: 'Allows any authenticated user to GET /api/accounts (their account list). The domain service scopes the response to only the accounts in the x-accounts header, so there is no risk of cross-user data leakage from the list endpoint.',
    policyText: `# ── Rule 5: Account list — any authenticated user ────────────
allow if {
    input.method == "GET"
    input.path == "/api/accounts"
    input.user_id != ""
}
# The domain service reads x-accounts header to scope results.
# Only accounts in the user's claims are returned.`,
    enforcedBy: 'OPA 0.63.0',
    file: 'docker/opa/policies/abc_authz.rego',
    httpMethods: ['GET'],
    paths: ['/api/accounts'],
  },
  {
    id: 'opa_rule_06',
    name: 'Reports — Premium / Admin Only',
    category: 'opa_domain',
    scope: 'Reports',
    failsafe: 'Deny',
    icon: ShieldIcon,
    purpose: 'Gates reporting endpoints behind the premium or admin tier. Basic-tier users attempting to access /api/reports/* receive 403 Forbidden from OPA. Tier is extracted from the AuthZ JWT generated by APIM and cannot be spoofed by the client.',
    policyText: `# ── Rule 6: Reporting — premium and admin only ───────────────
allow if {
    input.user_tier in {"premium", "admin"}
    startswith(input.path, "/api/reports")
}
# input.user_tier comes from the Keycloak JWT (RS256 signed).
# Basic-tier users cannot spoof a premium tier claim.`,
    enforcedBy: 'OPA 0.63.0',
    file: 'docker/opa/policies/abc_authz.rego',
    httpMethods: ['GET'],
    paths: ['/api/reports/*'],
  },
  {
    id: 'opa_rule_07',
    name: 'Transactions — Premium + Ownership',
    category: 'opa_domain',
    scope: 'Transactions',
    failsafe: 'Deny',
    icon: AccountBalanceIcon,
    purpose: 'Two-condition gate: user must be premium or admin tier AND must own the account whose transactions are requested. Both conditions must be true simultaneously. A basic-tier user with account ownership is still blocked. A premium user without ownership is also blocked.',
    policyText: `# ── Rule 7: Transactions — premium + ownership ───────────────
allow if {
    input.user_tier in {"premium", "admin"}
    startswith(input.path, "/api/transactions")
    account_id := account_from_path(input.path)
    account_id in input.accounts
}
# Compound condition: tier AND ownership.
# A basic user who owns the account is still denied.`,
    enforcedBy: 'OPA 0.63.0',
    file: 'docker/opa/policies/abc_authz.rego',
    httpMethods: ['GET'],
    paths: ['/api/transactions/{id}'],
  },
  {
    id: 'opa_rule_08',
    name: 'Admin Endpoints — Admin Tier Only',
    category: 'opa_domain',
    scope: 'Admin',
    failsafe: 'Deny',
    icon: SecurityIcon,
    purpose: 'Hard gates all /api/admin/* paths behind the admin tier. Non-admin users receive 403 from OPA. The admin tier is set in Keycloak and propagated through the Keycloak JWT — it cannot be changed by the end user.',
    policyText: `# ── Rule 8: Admin endpoints — admin tier only ────────────────
allow if {
    input.user_tier == "admin"
    startswith(input.path, "/api/admin")
}
# Only admin tier can reach /api/admin/*.
# This covers: /api/admin/users, /api/admin/audit, etc.`,
    enforcedBy: 'OPA 0.63.0',
    file: 'docker/opa/policies/abc_authz.rego',
    httpMethods: ['GET'],
    paths: ['/api/admin/*'],
  },
  {
    id: 'opa_rule_m2m',
    name: 'M2M / Genesys Flow',
    category: 'opa_domain',
    scope: 'M2M',
    failsafe: 'Deny',
    icon: ApiIcon,
    purpose: 'Allows machine-to-machine (M2M) consumers such as Genesys or external service accounts to access domain endpoints at /api/domain/*. M2M clients use the OAuth 2.0 client_credentials grant (not the browser OIDC flow) and receive user_tier: "m2m" in their JWT.',
    policyText: `# ── M2M: Genesys / external consumer ─────────────────────────
allow if {
    input.user_tier == "m2m"
    input.method == "GET"
    startswith(input.path, "/api/domain/")
}
# External consumers use client_credentials grant.
# Identified by user_tier == "m2m" and client_id in claims.`,
    enforcedBy: 'OPA 0.63.0',
    file: 'docker/opa/policies/abc_authz.rego',
    httpMethods: ['GET'],
    paths: ['/api/domain/*'],
  },

  // ── OPA Portal API Rules ──
  {
    id: 'opa_portal_health',
    name: 'Portal Health — Public',
    category: 'opa_portal',
    scope: 'Global',
    failsafe: 'Allow',
    icon: VerifiedUserIcon,
    purpose: 'Allows public access to /portal-api/health without credentials. Required for Docker healthcheck probes on the abc-apim-sim and abc-portal-api containers.',
    policyText: `# ── Portal Rule 9: Portal health — public ────────────────────
allow if {
    input.path == "/portal-api/health"
}`,
    enforcedBy: 'OPA 0.63.0',
    file: 'docker/opa/policies/abc_authz.rego',
    httpMethods: ['GET'],
    paths: ['/portal-api/health'],
  },
  {
    id: 'opa_portal_me',
    name: 'Portal Me / Dashboard / Accounts — Any Auth',
    category: 'opa_portal',
    scope: 'Profile',
    failsafe: 'Deny',
    icon: ManageAccountsIcon,
    purpose: 'Allows any authenticated user to call /portal-api/me, /portal-api/dashboard, and /portal-api/accounts. These are the core portal endpoints available to all tiers. The portal service scopes responses to the authenticated user.',
    policyText: `# ── Portal Rule 10: Core portal endpoints — any auth user ─────
allow if {
    input.method == "GET"
    input.path in {"/portal-api/me", "/portal-api/dashboard", "/portal-api/accounts"}
    input.user_id != ""
}`,
    enforcedBy: 'OPA 0.63.0',
    file: 'docker/opa/policies/abc_authz.rego',
    httpMethods: ['GET'],
    paths: ['/portal-api/me', '/portal-api/dashboard', '/portal-api/accounts'],
  },
  {
    id: 'opa_portal_account_detail',
    name: 'Portal Account Detail — Ownership',
    category: 'opa_portal',
    scope: 'Account',
    failsafe: 'Deny',
    icon: AccountBalanceIcon,
    purpose: 'Mirror of Domain API rule 4 for the Portal API. Allows account detail GET requests only when the account ID in the path is present in the user\'s accounts claim. Excludes /transactions and /transfer suffixes (covered by separate rules).',
    policyText: `# ── Portal Rule 11: Account detail — ownership ───────────────
allow if {
    input.method == "GET"
    startswith(input.path, "/portal-api/accounts/")
    not endswith(input.path, "/transactions")
    not endswith(input.path, "/transfer")
    account_id := account_from_path(input.path)
    account_id in input.accounts
}`,
    enforcedBy: 'OPA 0.63.0',
    file: 'docker/opa/policies/abc_authz.rego',
    httpMethods: ['GET'],
    paths: ['/portal-api/accounts/{id}'],
  },
  {
    id: 'opa_portal_transactions',
    name: 'Portal Transactions — Premium + Ownership',
    category: 'opa_portal',
    scope: 'Transactions',
    failsafe: 'Deny',
    icon: AccountBalanceIcon,
    purpose: 'Mirror of Domain API rule 7 for the Portal API. Requires premium or admin tier AND account ownership to access transaction history. Applied specifically to paths ending in /transactions.',
    policyText: `# ── Portal Rule 12: Transactions — premium + ownership ────────
allow if {
    input.method == "GET"
    startswith(input.path, "/portal-api/accounts/")
    endswith(input.path, "/transactions")
    input.user_tier in {"premium", "admin"}
    account_id := account_from_path(input.path)
    account_id in input.accounts
}`,
    enforcedBy: 'OPA 0.63.0',
    file: 'docker/opa/policies/abc_authz.rego',
    httpMethods: ['GET'],
    paths: ['/portal-api/accounts/{id}/transactions'],
  },
  {
    id: 'opa_portal_transfer',
    name: 'Portal Transfer — Premium + Ownership',
    category: 'opa_portal',
    scope: 'Transfer',
    failsafe: 'Deny',
    icon: AccountBalanceIcon,
    purpose: 'Four-condition gate for fund transfers: POST method, path matching /portal-api/accounts/*/transfer, premium or admin tier, and account ownership. All four must be true simultaneously. Basic-tier users are blocked regardless of account ownership.',
    policyText: `# ── Portal Rule 13: Transfer — premium + ownership ───────────
allow if {
    input.method == "POST"
    startswith(input.path, "/portal-api/accounts/")
    endswith(input.path, "/transfer")
    input.user_tier in {"premium", "admin"}
    account_id := account_from_path(input.path)
    account_id in input.accounts
}`,
    enforcedBy: 'OPA 0.63.0',
    file: 'docker/opa/policies/abc_authz.rego',
    httpMethods: ['POST'],
    paths: ['/portal-api/accounts/{id}/transfer'],
  },
  {
    id: 'opa_portal_reports',
    name: 'Portal Reports — Premium / Admin',
    category: 'opa_portal',
    scope: 'Reports',
    failsafe: 'Deny',
    icon: ShieldIcon,
    purpose: 'Mirror of Domain API rule 6 for Portal API. Requires premium or admin tier for /portal-api/reports/* paths. Basic-tier users receive 403 from OPA before the Portal API is reached.',
    policyText: `# ── Portal Rule 14: Reports — premium and admin only ──────────
allow if {
    input.user_tier in {"premium", "admin"}
    startswith(input.path, "/portal-api/reports")
}`,
    enforcedBy: 'OPA 0.63.0',
    file: 'docker/opa/policies/abc_authz.rego',
    httpMethods: ['GET'],
    paths: ['/portal-api/reports/*'],
  },
  {
    id: 'opa_portal_admin',
    name: 'Portal Admin — Admin Tier Only',
    category: 'opa_portal',
    scope: 'Admin',
    failsafe: 'Deny',
    icon: SecurityIcon,
    purpose: 'Mirror of Domain API rule 8 for Portal API. Hard gates all /portal-api/admin/* paths behind the admin tier. Covers /portal-api/admin/users and /portal-api/admin/audit.',
    policyText: `# ── Portal Rule 15: Admin — admin tier only ──────────────────
allow if {
    input.user_tier == "admin"
    startswith(input.path, "/portal-api/admin")
}`,
    enforcedBy: 'OPA 0.63.0',
    file: 'docker/opa/policies/abc_authz.rego',
    httpMethods: ['GET'],
    paths: ['/portal-api/admin/*'],
  },

  // ── APIM Pipeline Stages ──
  {
    id: 'apim_stage_1',
    name: 'Identity Extraction',
    category: 'apim_pipeline',
    scope: 'Global',
    failsafe: 'Deny (401)',
    icon: ManageAccountsIcon,
    purpose: 'First enforcement stage in the APIM middleware pipeline. Extracts user identity from oauth2-proxy-injected headers (x-auth-request-user, x-auth-request-email, x-auth-request-access-token). Falls back to Bearer token parsing for M2M flows. Returns 401 if no identity is found.',
    policyText: `# Stage 1 — Identity Extraction (apim-sim/src/main.py)
user_id    = request.headers.get("x-auth-request-user", "")
user_email = request.headers.get("x-auth-request-email", "")
raw_token  = request.headers.get("x-auth-request-access-token", "")

# Fallback: Bearer token for M2M / Genesys
if not user_id:
    auth = request.headers.get("authorization", "")
    if auth.startswith("Bearer "):
        raw_token = auth[7:]
        claims    = decode_jwt_claims(raw_token)
        user_id   = claims.get("sub", claims.get("client_id", ""))

if not user_id:
    return JSONResponse(status_code=401, ...)`,
    enforcedBy: 'APIM Sim / FastAPI middleware',
    file: 'apim-sim/src/main.py',
    httpMethods: ['ALL'],
    paths: ['All paths (except PUBLIC_PATHS)'],
  },
  {
    id: 'apim_stage_2',
    name: 'JWT Decode + Claims Extract',
    category: 'apim_pipeline',
    scope: 'Global',
    failsafe: 'Deny',
    icon: TokenIcon,
    purpose: 'Decodes the JWT from oauth2-proxy headers without re-verifying the signature (oauth2-proxy already verified it). Extracts user_tier, sub, and email claims. Falls back to "basic" tier if the tier claim is absent.',
    policyText: `# Stage 2 — JWT Decode (apim-sim/src/main.py)
def decode_jwt_claims(token: str) -> dict:
    """Decode JWT without signature verification
       (already verified by oauth2-proxy upstream)."""
    try:
        return pyjwt.decode(token,
            options={"verify_signature": False})
    except Exception:
        return {}

claims    = decode_jwt_claims(raw_token) if raw_token else {}
user_tier = claims.get("user_tier", "basic")`,
    enforcedBy: 'APIM Sim / PyJWT',
    file: 'apim-sim/src/main.py',
    httpMethods: ['ALL'],
    paths: ['All authenticated paths'],
  },
  {
    id: 'apim_stage_3',
    name: 'Account Claims Fetch',
    category: 'apim_pipeline',
    scope: 'Global',
    failsafe: 'Empty list (no deny)',
    icon: AccountBalanceIcon,
    purpose: 'Calls the Accounts API to get the authenticated user\'s account list. The list becomes the accounts claim in the AuthZ JWT. A 2-second timeout applies — if the Accounts API is unavailable, the accounts list defaults to empty (which will cause OPA to deny most account-level requests).',
    policyText: `# Stage 3 — Account Claims Fetch (apim-sim/src/main.py)
accounts: list[str] = []
try:
    async with httpx.AsyncClient(timeout=2.0) as client:
        acc_resp = await client.get(
            f"{ACCOUNTS_API_URL}/accounts/{user_id}")
    if acc_resp.status_code == 200:
        accounts = acc_resp.json().get("accounts", [])
except Exception:
    accounts = []  # fail-safe: OPA will deny most paths`,
    enforcedBy: 'APIM Sim / httpx',
    file: 'apim-sim/src/main.py',
    httpMethods: ['ALL'],
    paths: ['All authenticated paths'],
  },
  {
    id: 'apim_stage_4',
    name: 'AuthZ JWT Generation',
    category: 'apim_pipeline',
    scope: 'Global',
    failsafe: 'N/A',
    icon: TokenIcon,
    purpose: 'Generates a short-lived AuthZ JWT (HS256, 15-minute TTL) containing the user\'s account IDs, tier, and identity. This JWT travels with every request to the domain service and can be independently verified. In production, signed with RSA instead of HS256.',
    policyText: `# Stage 4 — AuthZ JWT (apim-sim/src/main.py)
def make_authz_jwt(user_id, user_email, user_tier, accounts):
    now = int(time.time())
    payload = {
        "iss":       "abc-apim",
        "sub":       user_id,
        "email":     user_email,
        "user_tier": user_tier,
        "accounts":  accounts,
        "iat":       now,
        "exp":       now + 900,  # 15-minute TTL
    }
    return pyjwt.encode(payload,
        AUTHZ_SIGNING_KEY, algorithm="HS256")`,
    enforcedBy: 'APIM Sim / PyJWT',
    file: 'apim-sim/src/main.py',
    httpMethods: ['ALL'],
    paths: ['All authenticated paths'],
  },
  {
    id: 'apim_stage_5',
    name: 'OPA Policy Check',
    category: 'apim_pipeline',
    scope: 'Global',
    failsafe: 'Deny (fail-closed)',
    icon: GavelIcon,
    purpose: 'Sends the request context to OPA and evaluates the policy decision. Fail-closed: any timeout, network error, or non-200 response from OPA results in a 403 deny. OPA has a 2-second timeout. This is the centralized authorization decision point for all 15 Rego rules.',
    policyText: `# Stage 5 — OPA Check (apim-sim/src/main.py)
async def check_opa(path, method, user_id,
                    user_tier, accounts) -> bool:
    payload = {"input": {
        "path": path, "method": method,
        "user_id": user_id, "user_tier": user_tier,
        "accounts": accounts,
    }}
    try:
        async with httpx.AsyncClient(timeout=2.0) as client:
            resp = await client.post(OPA_URL, json=payload)
        if resp.status_code != 200:
            return False   # server error → deny
        return resp.json().get("result", False)
    except Exception:
        return False       # unreachable → deny`,
    enforcedBy: 'APIM Sim → OPA 0.63.0',
    file: 'apim-sim/src/main.py',
    httpMethods: ['ALL'],
    paths: ['All authenticated paths'],
  },
  {
    id: 'apim_stage_6',
    name: 'Rate Limit Check',
    category: 'apim_pipeline',
    scope: 'Global',
    failsafe: 'Deny (429)',
    icon: SpeedIcon,
    purpose: 'Enforces the per-tier request rate limit using a Redis sorted-set sliding window algorithm. The pipeline runs atomically: ZREMRANGEBYSCORE → ZCARD → ZADD → EXPIRE. Admin tier skips Redis entirely. Returns 429 when the window count meets or exceeds the tier limit.',
    policyText: `# Stage 6 — Rate Limit (apim-sim/src/main.py)
RATE_LIMITS = {
    "basic":   20,    # req/60s
    "premium": 100,   # req/60s
    "admin":   None,  # unlimited
    "m2m":     500,   # req/60s
}

async def check_rate_limit(user_id, tier):
    limit = RATE_LIMITS.get(tier)
    if limit is None:
        return True, 9999  # admin: skip Redis
    window, key = 60.0, f"ratelimit:{user_id}"
    now, window_start = time.time(), time.time() - 60.0
    async with redis_client.pipeline(transaction=True) as p:
        p.zremrangebyscore(key, 0, window_start)
        p.zcard(key)
        p.zadd(key, {str(now): now})
        p.expire(key, int(window) + 1)
        results = await p.execute()
    count_before = results[1]
    if count_before >= limit:
        return False, 0
    return True, max(0, limit - count_before - 1)`,
    enforcedBy: 'APIM Sim / redis.asyncio',
    file: 'apim-sim/src/main.py',
    httpMethods: ['ALL'],
    paths: ['All authenticated paths'],
  },
  {
    id: 'apim_stage_7',
    name: 'Header Injection',
    category: 'apim_pipeline',
    scope: 'Global',
    failsafe: 'N/A',
    icon: ApiIcon,
    purpose: 'Injects the enriched identity headers into the forwarded request. Domain and portal services trust these headers completely — they contain the authoritative user context. The x-gateway header marks the request origin for traceability.',
    policyText: `# Stage 7 — Header Injection (apim-sim/src/main.py)
# Headers injected on every forwarded request:
injected_headers = {
    "x-user-id":            user_id,
    "x-user-email":         user_email,
    "x-user-tier":          user_tier,
    "x-authz-token":        authz_token,
    "x-accounts":           json.dumps(accounts),
    "x-gateway":            "apim-sim",
    "x-authenticated-user": user_id,
}
# Remove oauth2-proxy headers (not for domain services)
# Add the injected_headers to the proxied request`,
    enforcedBy: 'APIM Sim',
    file: 'apim-sim/src/main.py',
    httpMethods: ['ALL'],
    paths: ['All authenticated paths'],
  },
  {
    id: 'apim_stage_8',
    name: 'Reverse Proxy',
    category: 'apim_pipeline',
    scope: 'Global',
    failsafe: 'N/A',
    icon: ApiIcon,
    purpose: 'Routes the enriched request to the appropriate backend service. /api/* routes to Domain API, /portal-api/* routes to Portal API, /session-api/* is handled by APIM itself. The routing rules mirror the Azure APIM wildcard routing policy in apim-policies/06-wildcard-routing.xml.',
    policyText: `# Stage 8 — Reverse Proxy (apim-sim/src/main.py)
# Route to appropriate backend:
if path.startswith("/portal-api/"):
    backend = PORTAL_API_URL    # http://abc-portal-api:8004
elif path.startswith("/api/"):
    backend = DOMAIN_API_URL    # http://abc-domain-api:8002
# Forward with injected headers using httpx streaming proxy
# Preserves HTTP method, body, and query parameters`,
    enforcedBy: 'APIM Sim / httpx',
    file: 'apim-sim/src/main.py',
    httpMethods: ['ALL'],
    paths: ['/api/*', '/portal-api/*'],
  },

  // ── Rate Limit Config ──
  {
    id: 'rate_basic',
    name: 'Basic Tier Rate Limit',
    category: 'rate_limit',
    scope: 'basic tier',
    failsafe: 'Deny (429)',
    icon: SpeedIcon,
    purpose: 'Limits basic-tier users to 20 requests per 60-second sliding window. After the 20th request in a 60-second window, all subsequent requests receive 429 Too Many Requests until the oldest timestamp falls outside the 60-second window.',
    policyText: `RATE_LIMITS = {
    "basic": 20,   # 20 requests / 60-second window
}
# Redis key: ratelimit:abc.user1
# Algorithm: sorted-set sliding window
# Window size: 60 seconds
# On exceed: 429 {"message":"Rate limit exceeded","limit":20,"window":"60s"}`,
    enforcedBy: 'APIM Sim / redis.asyncio',
    file: 'apim-sim/src/main.py',
    httpMethods: ['ALL'],
    paths: ['All authenticated paths for basic-tier users'],
  },
  {
    id: 'rate_premium',
    name: 'Premium Tier Rate Limit',
    category: 'rate_limit',
    scope: 'premium tier',
    failsafe: 'Deny (429)',
    icon: SpeedIcon,
    purpose: 'Limits premium-tier users to 100 requests per 60-second window. Gives premium users 5x the throughput of basic users, supporting richer portal interactions such as chart loading, transaction history paging, and report generation.',
    policyText: `RATE_LIMITS = {
    "premium": 100,   # 100 requests / 60-second window
}
# Applies to abc.user2, abc.user3 (premium tier)
# 5x higher limit than basic tier
# Same Redis sliding-window algorithm`,
    enforcedBy: 'APIM Sim / redis.asyncio',
    file: 'apim-sim/src/main.py',
    httpMethods: ['ALL'],
    paths: ['All authenticated paths for premium-tier users'],
  },
  {
    id: 'rate_admin',
    name: 'Admin Tier — Unlimited',
    category: 'rate_limit',
    scope: 'admin tier',
    failsafe: 'N/A (always allow)',
    icon: SpeedIcon,
    purpose: 'Admin-tier users have no rate limit. The check_rate_limit function returns (True, 9999) immediately without consulting Redis. This ensures compliance audits, bulk user management, and incident response actions are never blocked by rate limiting.',
    policyText: `RATE_LIMITS = {
    "admin": None,   # None = unlimited (skip Redis entirely)
}
# check_rate_limit("abc.admin", "admin"):
#   limit = None
#   if limit is None: return True, 9999
# No Redis keys created for admin users`,
    enforcedBy: 'APIM Sim',
    file: 'apim-sim/src/main.py',
    httpMethods: ['ALL'],
    paths: ['All authenticated paths for admin-tier users'],
  },
]

// ── Category metadata ─────────────────────────────────────────────────────────
const CAT_ORDER = ['apim_pipeline', 'opa_domain', 'opa_portal', 'rate_limit']

// ── PolicyRow component ────────────────────────────────────────────────────────
function PolicyRow({ policy, selected, onClick }) {
  const cat = CATEGORIES[policy.category]
  const isSel = selected === policy.id
  const Ic = policy.icon

  return (
    <Box
      onClick={onClick}
      sx={{
        display: 'flex', alignItems: 'center', gap: 1, px: 1.5, py: 1,
        cursor: 'pointer', borderRadius: 1, mb: 0.3,
        bgcolor: isSel ? `${cat.color}18` : 'transparent',
        border: `1px solid ${isSel ? `${cat.color}55` : 'transparent'}`,
        '&:hover': { bgcolor: `${cat.color}10` },
      }}
    >
      <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: cat.color, flexShrink: 0 }} />
      <Ic sx={{ color: cat.color, fontSize: 14, flexShrink: 0 }} />
      <Typography variant="caption" sx={{ color: isSel ? cat.color : '#94a3b8', fontWeight: isSel ? 700 : 400, flex: 1, lineHeight: 1.3, fontSize: 11 }}>
        {policy.name}
      </Typography>
      <Chip label={policy.scope} size="small" sx={{ bgcolor: '#1e293b', color: '#64748b', fontSize: 9, height: 16, flexShrink: 0 }} />
    </Box>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function SettingsPage() {
  const [search,   setSearch]   = useState('')
  const [selected, setSelected] = useState(null)

  const filtered = POLICIES.filter(p =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    p.scope.toLowerCase().includes(search.toLowerCase()) ||
    p.category.toLowerCase().includes(search.toLowerCase())
  )

  const selPolicy = POLICIES.find(p => p.id === selected) ?? null
  const cat = selPolicy ? CATEGORIES[selPolicy.category] : null

  return (
    <Box sx={{ display: 'flex', height: 'calc(100vh - 64px)', overflow: 'hidden', bgcolor: '#080f1a' }}>
      {/* ── Left sidebar ─────────────────────────────────────────── */}
      <Box sx={{ width: 280, borderRight: '1px solid #1e293b', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
        {/* Header */}
        <Box sx={{ p: 2, borderBottom: '1px solid #1e293b' }}>
          <Typography variant="subtitle2" fontWeight={700} sx={{ color: '#f1f5f9', mb: 0.3 }}>
            Settings · Policy Registry
          </Typography>
          <Typography variant="caption" sx={{ color: '#64748b' }}>
            {POLICIES.length} policies · OPA 0.63.0 / APIM Sim
          </Typography>
        </Box>

        {/* Search */}
        <Box sx={{ p: 1.5, borderBottom: '1px solid #1e293b' }}>
          <TextField
            size="small"
            fullWidth
            placeholder="Search policies..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            InputProps={{
              startAdornment: <InputAdornment position="start"><SearchIcon sx={{ color: '#475569', fontSize: 16 }} /></InputAdornment>,
              sx: { bgcolor: '#0b1422', color: '#94a3b8', '& .MuiOutlinedInput-notchedOutline': { borderColor: '#1e293b' }, fontSize: 12 },
            }}
          />
        </Box>

        {/* Policy list grouped by category */}
        <Box sx={{ flex: 1, overflowY: 'auto', p: 1.5 }}>
          {CAT_ORDER.map(catKey => {
            const catMeta = CATEGORIES[catKey]
            const catPolicies = filtered.filter(p => p.category === catKey)
            if (catPolicies.length === 0) return null
            return (
              <Box key={catKey} mb={2}>
                <Typography variant="caption" sx={{ color: catMeta.color, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, fontSize: 9, display: 'block', mb: 0.7, px: 1.5 }}>
                  {catMeta.label}
                </Typography>
                {catPolicies.map(p => (
                  <PolicyRow
                    key={p.id}
                    policy={p}
                    selected={selected}
                    onClick={() => setSelected(p.id === selected ? null : p.id)}
                  />
                ))}
              </Box>
            )
          })}
        </Box>
      </Box>

      {/* ── Right panel ──────────────────────────────────────────── */}
      {selPolicy ? (
        <Box sx={{ flex: 1, overflowY: 'auto', p: 3 }}>
          {/* Policy header */}
          <Box display="flex" alignItems="flex-start" justifyContent="space-between" mb={2}>
            <Box>
              <Box display="flex" gap={1} mb={1} flexWrap="wrap">
                <Chip label={CATEGORIES[selPolicy.category].label} size="small" sx={{ bgcolor: `${cat.color}22`, color: cat.color, fontWeight: 700, fontSize: 10 }} />
                <Chip label={selPolicy.scope} size="small" sx={{ bgcolor: '#1e293b', color: '#94a3b8', fontSize: 10 }} />
                <Chip
                  label={`Failsafe: ${selPolicy.failsafe}`}
                  size="small"
                  sx={{
                    bgcolor: selPolicy.failsafe.includes('Deny') ? '#1a0505' : '#051a0e',
                    color: selPolicy.failsafe.includes('Deny') ? '#f87171' : '#4ade80',
                    border: `1px solid ${selPolicy.failsafe.includes('Deny') ? '#f8717133' : '#4ade8033'}`,
                    fontSize: 10,
                  }}
                />
                <Chip icon={<LockIcon sx={{ fontSize: 11 }} />} label="Read-only" size="small" sx={{ bgcolor: '#1e293b', color: '#64748b', fontSize: 10 }} />
              </Box>
              <Typography variant="h5" fontWeight={700} sx={{ color: '#f1f5f9', mb: 0.3 }}>{selPolicy.name}</Typography>
              <Typography variant="caption" sx={{ color: '#64748b', fontFamily: 'monospace' }}>{selPolicy.id}</Typography>
            </Box>
            <IconButton size="small" onClick={() => setSelected(null)} sx={{ color: '#64748b' }}>
              <Box sx={{ fontSize: 18, lineHeight: 1 }}>×</Box>
            </IconButton>
          </Box>

          {/* Stats row */}
          <Grid3 items={[
            { label: 'Enforced By', value: selPolicy.enforcedBy },
            { label: 'Methods', value: selPolicy.httpMethods.join(', ') },
            { label: 'Failsafe', value: selPolicy.failsafe },
          ]} accentColor={cat.color} />

          <Divider sx={{ borderColor: '#1e293b', my: 2 }} />

          {/* Identifiers */}
          <Section title="Identifiers" color={cat.color}>
            <Row label="Policy ID"  value={selPolicy.id} />
            <Row label="Category"   value={selPolicy.category} />
            <Row label="Source File" value={selPolicy.file} mono />
            <Row label="Paths"      value={selPolicy.paths.join(', ')} mono />
          </Section>

          {/* Purpose */}
          <Section title="Purpose" color={cat.color}>
            <Typography variant="body2" sx={{ color: '#94a3b8', lineHeight: 1.8 }}>
              {selPolicy.purpose}
            </Typography>
          </Section>

          {/* Policy text */}
          <Section title="Policy / Implementation" color={cat.color}>
            <Box sx={{ position: 'relative' }}>
              <Box sx={{ position: 'absolute', top: 8, right: 8, display: 'flex', gap: 0.5 }}>
                <LockIcon sx={{ color: '#475569', fontSize: 14 }} />
                <Typography variant="caption" sx={{ color: '#475569', fontSize: 10 }}>read-only</Typography>
              </Box>
              <Box
                sx={{
                  bgcolor: '#040d14', border: `1px solid ${cat.color}33`, borderRadius: 1, p: 2,
                  maxHeight: 400, overflowY: 'auto',
                  fontFamily: 'monospace', fontSize: 11, color: cat.color,
                  lineHeight: 1.7,
                  whiteSpace: 'pre',
                  overflowX: 'auto',
                }}
              >
                {selPolicy.policyText}
              </Box>
            </Box>
          </Section>
        </Box>
      ) : (
        <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Box textAlign="center">
            <PolicyIcon sx={{ fontSize: 48, color: '#1e293b', mb: 2 }} />
            <Typography variant="subtitle1" sx={{ color: '#334155' }}>Select a policy to view details</Typography>
            <Typography variant="caption" sx={{ color: '#1e293b' }}>{POLICIES.length} security policies · read-only</Typography>
          </Box>
        </Box>
      )}
    </Box>
  )
}

// ── Helper sub-components ──────────────────────────────────────────────────────

function Section({ title, color, children }) {
  return (
    <Box mb={3}>
      <Typography variant="caption" sx={{ color, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', mb: 1, fontSize: 10 }}>
        {title}
      </Typography>
      {children}
    </Box>
  )
}

function Row({ label, value, mono }) {
  return (
    <Box display="flex" gap={2} mb={0.7}>
      <Typography variant="caption" sx={{ color: '#475569', minWidth: 100, flexShrink: 0 }}>{label}</Typography>
      <Typography variant="caption" sx={{ color: '#94a3b8', fontFamily: mono ? 'monospace' : 'inherit', wordBreak: 'break-all' }}>{value}</Typography>
    </Box>
  )
}

function Grid3({ items, accentColor }) {
  return (
    <Box display="flex" gap={2} flexWrap="wrap" mb={2}>
      {items.map(item => (
        <Box key={item.label} sx={{ bgcolor: '#0b1422', border: '1px solid #1e293b', borderRadius: 1, px: 2, py: 1, minWidth: 120 }}>
          <Typography variant="caption" sx={{ color: '#475569', display: 'block', fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5 }}>{item.label}</Typography>
          <Typography variant="body2" fontWeight={700} sx={{ color: accentColor }}>{item.value}</Typography>
        </Box>
      ))}
    </Box>
  )
}
