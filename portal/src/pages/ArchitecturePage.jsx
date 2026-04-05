/**
 * ArchitecturePage.jsx
 * Displays the full ABC AuthStack system architecture — every component,
 * its data-flow, key facts, design rationale, and source files.
 * Click any card to open the slide-in detail panel.
 */

import { useState }   from 'react'
import {
  Box, Card, CardActionArea, CardContent, Chip, Divider,
  Drawer, Grid, IconButton, Typography, Stack,
} from '@mui/material'
import CloseIcon            from '@mui/icons-material/Close'
import DnsIcon              from '@mui/icons-material/Dns'
import HttpIcon             from '@mui/icons-material/Http'
import StorageIcon          from '@mui/icons-material/Storage'
import LockIcon             from '@mui/icons-material/Lock'
import PolicyIcon           from '@mui/icons-material/Policy'
import SecurityIcon         from '@mui/icons-material/Security'
import ApiIcon              from '@mui/icons-material/Api'
import DevicesIcon          from '@mui/icons-material/Devices'
import AccountBalanceIcon   from '@mui/icons-material/AccountBalance'
import SwapHorizIcon        from '@mui/icons-material/SwapHoriz'
import SpeedIcon            from '@mui/icons-material/Speed'
import ManageAccountsIcon   from '@mui/icons-material/ManageAccounts'
import GavelIcon            from '@mui/icons-material/Gavel'

// ── Card type colours ──────────────────────────────────────────────────────────
const TYPE_STYLE = {
  service:       { bg: '#0d2137', border: '#1e6fa838', icon: '#60a5fa', text: '#bfdbfe', sub: '#93c5fd88', dot: '#60a5fa', badge: 'Service' },
  orchestration: { bg: '#130d37', border: '#7c3aed38', icon: '#a78bfa', text: '#ede9fe', sub: '#c4b5fd88', dot: '#a78bfa', badge: 'Orchestration' },
  store:         { bg: '#071e28', border: '#0ea5e938', icon: '#38bdf8', text: '#e0f2fe', sub: '#7dd3fc88', dot: '#38bdf8', badge: 'Store' },
  auth:          { bg: '#1a0d00', border: '#f97316aa', icon: '#fb923c', text: '#fed7aa', sub: '#fdba7488', dot: '#fb923c', badge: 'Auth' },
  policy:        { bg: '#052010', border: '#22c55e38', icon: '#4ade80', text: '#dcfce7', sub: '#86efac88', dot: '#4ade80', badge: 'Policy' },
  frontend:      { bg: '#120d1f', border: '#8b5cf638', icon: '#c084fc', text: '#f3e8ff', sub: '#d8b4fe88', dot: '#c084fc', badge: 'Frontend' },
  edge:          { bg: '#0a1a0a', border: '#16a34a38', icon: '#22c55e', text: '#d1fae5', sub: '#6ee7b788', dot: '#22c55e', badge: 'Edge Proxy' },
}

// ── All architecture items ─────────────────────────────────────────────────────
const ITEMS = [
  // ── Frontend
  {
    id: 'portal',
    label: 'ABC Wealth Portal',
    sublabel: 'React 18 + Vite · port 5173',
    type: 'frontend',
    icon: DevicesIcon,
    detail: {
      description:
        'React 18 single-page application served by the Vite dev server inside the abc-portal container. Styled with MUI 5 (Material UI) and uses Recharts for portfolio charts. All API calls go through the Caddy edge proxy with credentials:include so the session cookie is always sent.',
      dataFlow: [
        'User navigates to http://abc.authstack.local/portal/*',
        'Caddy reverse-proxies /portal/* to abc-portal:5173 (Vite)',
        'React app boots and calls GET /session-api/info to check session',
        'If session exists, AuthContext stores user payload (user_id, tier, accounts)',
        'ProtectedRoute gate passes — Layout + page component renders',
        'Page makes API calls via api.get("/portal-api/...") — cookie auto-sent',
        'On 401 response, client.js redirects to oauth2-proxy sign-in',
      ],
      keyFacts: [
        'basename="/portal" in BrowserRouter strips /portal prefix from all routing',
        'AuthContext fetches /session-api/info once on mount — no polling',
        'All fetch calls use credentials:"include" to send the _abc_session cookie',
        'On 401, the browser is sent to oauth2-proxy sign_in — not a local login page',
        'Navigation is tier-gated in Layout.jsx — admin items hidden for basic users',
        'Port 5173 is exposed on the host but traffic should flow via Caddy at port 80',
      ],
      designDecision:
        'Vite was chosen over CRA for its sub-second HMR and native ESM. The portal runs as a Vite dev server inside Docker so source changes reflect instantly without rebuilding the container.',
      files: [
        'portal/src/App.jsx',
        'portal/src/context/AuthContext.jsx',
        'portal/src/components/Layout.jsx',
        'portal/src/components/ProtectedRoute.jsx',
        'portal/src/api/client.js',
        'portal/vite.config.js',
        'portal/package.json',
      ],
      technology: ['React 18', 'Vite 5', 'MUI 5', 'Recharts 2', 'react-router-dom 6'],
    },
  },

  // ── Edge
  {
    id: 'caddy',
    label: 'Caddy Edge Proxy',
    sublabel: 'caddy:2.7-alpine · port 80',
    type: 'edge',
    icon: HttpIcon,
    detail: {
      description:
        'Caddy acts as the edge reverse proxy, simulating Cloudflare / Azure Front Door. It routes traffic to the correct backend based on path prefix. It is the only container with an externally-exposed port (80); all internal services communicate over the abc-net Docker bridge network.',
      dataFlow: [
        '/auth/*  proxied to abc-keycloak:8080 (OIDC endpoints)',
        '/oauth2/* proxied to abc-oauth2-proxy:4180 (OIDC callback + sign-out)',
        '/api/*, /session-api/*, /portal-api/* proxied to abc-oauth2-proxy:4180 (auth-gated)',
        'oauth2-proxy validates cookie and forwards with x-auth-request-* headers',
        '/portal redirect to /portal/, then /portal/* proxied to abc-portal:5173',
        '/opa/* proxied to abc-opa:8181 (dev visibility only)',
        '/* served from /srv/frontend static files (original HTML demo)',
      ],
      keyFacts: [
        'Single externally-exposed port (80) — all traffic enters through Caddy',
        'No TLS locally; production uses Cloudflare TLS termination',
        'Simulates Azure Front Door WAF + routing layer',
        'HMR WebSocket for Vite connects directly to host port 5173 (exposed separately)',
        '/portal redirect prevents path-stripping issues in BrowserRouter',
        'OPA endpoint exposed at /opa/ for dev inspection — would be removed in production',
      ],
      designDecision:
        'Caddy was chosen over Nginx for its declarative Caddyfile syntax and automatic HTTPS capability (unused locally but available for staging). The configuration is ~50 lines vs hundreds for equivalent Nginx config.',
      files: ['docker/caddy/Caddyfile', 'docker-compose.yml'],
      technology: ['Caddy 2.7', 'Docker', 'Reverse Proxy'],
    },
  },

  // ── Auth
  {
    id: 'keycloak',
    label: 'Keycloak (OIDC IdP)',
    sublabel: 'keycloak:24.0 · port 8180',
    type: 'auth',
    icon: LockIcon,
    detail: {
      description:
        'Keycloak runs two realms: abc-realm (the Service Provider) and webseal-sim (the Identity Provider that simulates on-premises Webseal / MyABCSSO). The abc-realm federates authentication to webseal-sim via OIDC identity broker. This simulates the target ABC architecture where the legacy Webseal IDP is federated into a modern SP without changing user credentials.',
      dataFlow: [
        'User clicks Sign In — oauth2-proxy redirects to Keycloak abc-realm /auth endpoint',
        'abc-realm detects webseal-oidc identity provider configured for the client',
        'Browser is redirected to webseal-sim realm login page',
        'User enters credentials (abc.user1 / Password1!) — webseal-sim authenticates',
        'webseal-sim issues OIDC token to abc-realm as the IDP callback',
        'abc-realm creates a session and issues its own RS256 JWT',
        'oauth2-proxy receives the authorization code, exchanges it for RS256 JWT',
        'JWT stored in Valkey; opaque session cookie set on browser',
      ],
      keyFacts: [
        'Two realms: abc-realm (SP) + webseal-sim (IDP simulation)',
        'Federation uses OIDC identity broker protocol — not SAML',
        'RS256 signed JWT — signature verifiable offline without Keycloak round-trip',
        'JWT issuer: http://abc.authstack.local/auth/realms/abc-realm',
        'Admin console accessible at /auth/admin (admin / KC_ADMIN_PASSWORD)',
        'Keycloak setup is automated by abc-keycloak-setup init container',
        'Health check polls /proc/net/tcp for port 0x1F90 (port 8080)',
      ],
      designDecision:
        'Keycloak was chosen because it supports multi-realm OIDC federation natively, which is the production pattern ABC will use. The two-realm setup (SP + Webseal sim) accurately represents the target state where Webseal authenticates users who then get OIDC tokens from the SP realm.',
      files: [
        'scripts/setup_keycloak.py',
        'scripts/Dockerfile.setup',
        'docker/oauth2-proxy/oauth2-proxy.cfg',
        'docker-compose.yml',
      ],
      technology: ['Keycloak 24.0', 'OIDC Auth Code + PKCE', 'RS256 JWT', 'Identity Federation'],
    },
  },

  // ── Service: oauth2-proxy
  {
    id: 'oauth2proxy',
    label: 'oauth2-proxy (BFF)',
    sublabel: 'oauth2-proxy v7.6.0 · port 4180',
    type: 'service',
    icon: SecurityIcon,
    detail: {
      description:
        'oauth2-proxy is the Backend-for-Frontend (BFF) session broker. It handles the OIDC Auth Code + PKCE flow, stores the JWT in Valkey, and sets an opaque httpOnly session cookie on the browser. On every subsequent request, it validates the cookie, retrieves the JWT from Valkey, and forwards identity headers to the upstream (APIM sim). The browser never sees the JWT.',
      dataFlow: [
        'Browser requests /oauth2/sign_in — oauth2-proxy starts OIDC flow with Keycloak',
        'After successful auth, oauth2-proxy receives the access + refresh tokens',
        'Tokens stored in Valkey under a random session ID key',
        'Browser receives _abc_session httpOnly cookie containing only the session ID',
        'Subsequent API requests arrive with the cookie — oauth2-proxy validates it against Valkey',
        'JWT retrieved from Valkey, injected as x-auth-request-access-token header',
        'Request forwarded to APIM sim with x-auth-request-user, x-auth-request-email headers',
      ],
      keyFacts: [
        'Cookie name: _abc_session — httpOnly, no JS access',
        'Session ID in cookie maps to JWT stored in Valkey (server-side)',
        'JWT TTL in Valkey matches Keycloak access token expiry',
        'Refresh token also stored — oauth2-proxy auto-refreshes transparently',
        'REDIS_URL injected from docker-compose env (overrides the .cfg file value)',
        'On sign-out: Valkey key deleted + Keycloak session invalidated',
        'Configuration in docker/oauth2-proxy/oauth2-proxy.cfg',
      ],
      designDecision:
        'BFF + httpOnly cookie was chosen over sending the JWT to the browser because it eliminates XSS JWT theft (no JS can read the cookie) and enables instant, server-side session revocation by deleting the Valkey key — something pure JWT approaches cannot achieve.',
      files: [
        'docker/oauth2-proxy/oauth2-proxy.cfg',
        'docker-compose.yml',
        'portal/src/api/client.js',
      ],
      technology: ['oauth2-proxy v7.6.0', 'OIDC Auth Code + PKCE', 'httpOnly cookie', 'Valkey/Redis session'],
    },
  },

  // ── Store: Valkey
  {
    id: 'valkey',
    label: 'Valkey (Session Store)',
    sublabel: 'valkey:8-alpine · port 6379',
    type: 'store',
    icon: StorageIcon,
    detail: {
      description:
        'Valkey is the Redis-compatible open-source key-value store that holds all server-side session data. It stores the JWT + refresh token mapped to the opaque session cookie value. It also maintains the Redis sorted-set sliding windows used by the APIM rate limiter. All data is persisted with AOF appendonly mode.',
      dataFlow: [
        'oauth2-proxy stores JWT under key: session_id (cookie value)',
        'oauth2-proxy reads JWT from Valkey on each incoming request',
        'APIM sim connects via redis.asyncio with pipeline transactions',
        'Rate limiter: ZREMRANGEBYSCORE + ZCARD + ZADD in atomic pipeline per request',
        'Key expiry set to rate-limit window + 1 second automatically',
        'On logout: oauth2-proxy deletes the session key — instant revocation',
        'Health check: valkey-cli -a $PASSWORD ping',
      ],
      keyFacts: [
        'Memory limit: 256 MB with allkeys-lru eviction policy',
        'AOF persistence enabled — sessions survive container restart',
        'Rate-limit keys: ratelimit:{user_id} — sorted set of timestamps',
        'Session keys managed by oauth2-proxy — key format is internal',
        'Connection requires VALKEY_PASSWORD from .env (requirepass)',
        'APIM sim uses asyncio redis pipeline for atomic rate-limit operations',
        'Redis-compatible: works with all standard Redis SDKs including redis.asyncio',
      ],
      designDecision:
        'Valkey was chosen over Redis because it is the open-source continuation of Redis after the 2024 licence change and is 100% API-compatible. In production, Azure Cache for Redis or a self-managed Valkey instance can be used with the same redis.asyncio client code.',
      files: ['docker-compose.yml', 'apim-sim/src/main.py'],
      technology: ['Valkey 8', 'Redis protocol', 'AOF persistence', 'Sorted-set rate limiting'],
    },
  },

  // ── Orchestration: APIM Sim
  {
    id: 'apim',
    label: 'APIM Enforcement Pipeline',
    sublabel: 'FastAPI middleware · port 8003',
    type: 'orchestration',
    icon: ManageAccountsIcon,
    detail: {
      description:
        'The APIM Simulation service implements an 8-step enforcement pipeline on every authenticated request. It is a FastAPI application using a single ASGI middleware that runs before any route handler. In production, this is replaced by an Azure APIM Self-Hosted Gateway running the XML policies in apim-policies/. The gateway is the only service that calls Accounts API and OPA — domain services never call them.',
      dataFlow: [
        'Step 1: Extract user identity from oauth2-proxy headers (x-auth-request-user, etc.)',
        'Step 2: Fall back to Bearer token for M2M / Genesys flows if no headers',
        'Step 3: Decode JWT claims (user_tier, sub, email) — no signature re-verify',
        'Step 4: Fetch account list from Accounts API GET /accounts/{user_id}',
        'Step 5: Build AuthZ JWT (HS256, 15-min TTL) containing account claims',
        'Step 6: Call OPA POST /v1/data/abc_authz/allow with input object — fail-closed',
        'Step 7: Check Redis sliding-window rate limit — return 429 if exceeded',
        'Step 8: Inject x-user-* headers, proxy request to Domain API or Portal API',
      ],
      keyFacts: [
        'Fail-closed: OPA timeout or error results in 403 deny',
        'Rate limits: basic=20/min, premium=100/min, admin=unlimited, m2m=500/min',
        'AuthZ JWT signing: HS256 with AUTHZ_SIGNING_KEY (RSA in production)',
        'AuthZ JWT TTL: 15 minutes',
        'Public paths bypassing pipeline: /health, /api/health, /portal-api/health',
        'Session info endpoint at /session-api/info bypasses OPA (returns decoded context)',
        'APIM XML policies in apim-policies/ show the production Azure APIM equivalent',
      ],
      designDecision:
        'A single FastAPI ASGI middleware was chosen to simulate the APIM pipeline accurately — each step mirrors an APIM XML policy (01-jwt-validate.xml through 06-wildcard-routing.xml). This lets engineers verify policy behaviour locally before deploying the XML to Azure APIM.',
      files: [
        'apim-sim/src/main.py',
        'apim-policies/01-jwt-validate.xml',
        'apim-policies/02-accounts-claims.xml',
        'apim-policies/03-authz-token.xml',
        'apim-policies/04-opa-enforce.xml',
        'apim-policies/05-header-inject-rate-limit.xml',
        'apim-policies/06-wildcard-routing.xml',
      ],
      technology: ['FastAPI', 'httpx', 'PyJWT', 'redis.asyncio', 'Azure APIM Self-Hosted Gateway (production)'],
    },
  },

  // ── Policy: OPA
  {
    id: 'opa',
    label: 'OPA Policy Engine',
    sublabel: 'openpolicyagent/opa:0.63.0 · port 8181',
    type: 'policy',
    icon: GavelIcon,
    detail: {
      description:
        'Open Policy Agent evaluates the 15-rule Rego policy on every protected request. APIM sends an input object (path, method, user_id, user_tier, accounts) and OPA returns {"result": true|false}. OPA is fail-closed — any error causes APIM to deny the request. The policy implements account-level ownership checks, tier-based feature gating, and admin/M2M access rules.',
      dataFlow: [
        'APIM sim sends POST /v1/data/abc_authz/allow with input object',
        'OPA evaluates package abc_authz against the 15 rules in order',
        'Default deny: if no rule fires, allow := false',
        'Rule 4: account_from_path() extracts account ID; checks input.accounts membership',
        'Rules 6-7: input.user_tier must be in {"premium","admin"} for reports/transactions',
        'Rule 8: input.user_tier must be "admin" for /api/admin/* paths',
        'OPA returns {"result": true} or {"result": false}',
        'APIM interprets false or any error as 403 Forbidden',
      ],
      keyFacts: [
        '15 explicit allow rules — default deny (fail-closed)',
        'Account-level isolation: rule 4 verifies account ID is in user claims list',
        'Tier-gated features: reporting and transactions require premium or admin',
        'Admin endpoints: /api/admin/* and /portal-api/admin/* — admin tier only',
        'M2M rule: user_tier == "m2m" for Genesys / external consumer flows',
        'Portal API rules (9-15) mirror the Domain API rules (1-9)',
        'HTTP timeout: 2 seconds — exceeded = fail-closed deny',
      ],
      designDecision:
        'OPA was chosen over application-level authorization because the Rego policy is version-controlled, auditable, and testable independently. Compliance teams can review abc_authz.rego without reading Python code. Rule changes deploy as OPA policy updates — no application redeployment needed.',
      files: [
        'docker/opa/policies/abc_authz.rego',
        'apim-sim/src/main.py',
        'apim-policies/04-opa-enforce.xml',
      ],
      technology: ['OPA 0.63.0', 'Rego', 'REST API', 'fail-closed enforcement'],
    },
  },

  // ── Service: Accounts API
  {
    id: 'accounts',
    label: 'Accounts API',
    sublabel: 'FastAPI · port 8000',
    type: 'service',
    icon: AccountBalanceIcon,
    detail: {
      description:
        'The Accounts API returns the list of account IDs and balances for a given user. It is called by the APIM enforcement pipeline on every authenticated request to build the account claims that go into the AuthZ JWT. In production this wraps the real Accounts domain service / database. In the demo it uses mock in-memory data representing 4 users and 8 accounts.',
      dataFlow: [
        'APIM receives authenticated request — needs to build AuthZ JWT',
        'APIM calls GET /accounts/{user_id} with the Keycloak sub claim',
        'Accounts API looks up user in MOCK_ACCOUNTS dict',
        'Returns account IDs, types, names, and balances',
        'APIM embeds account_ids list in the AuthZ JWT claims',
        'AuthZ JWT forwarded with every request to Domain/Portal API',
        'Domain services perform defence-in-depth check against x-accounts header',
      ],
      keyFacts: [
        '4 demo users: abc.user1 (3 accounts), abc.user2 (2), abc.user3 (3), abc.admin (4)',
        '8 accounts total: IRA, BROK, 401K, HSA types',
        'Unknown user returns empty accounts list (not 404) — no exposure of user existence',
        'GET /accounts returns all users — admin / audit endpoint',
        'In production: wraps the real ABC Accounts domain service / DB query',
        'APIM timeout for Accounts API call: 2 seconds',
        'No auth code in Accounts API — network-level protection only',
      ],
      files: ['accounts-api/src/main.py', 'accounts-api/requirements.txt', 'accounts-api/Dockerfile'],
      technology: ['FastAPI', 'Python 3', 'In-memory mock data'],
    },
  },

  // ── Service: Domain API
  {
    id: 'domain',
    label: 'Domain API',
    sublabel: 'FastAPI · port 8002',
    type: 'service',
    icon: ApiIcon,
    detail: {
      description:
        'The Domain API is the original ABC demo backend. It contains zero authentication or authorization code — it simply reads the identity headers that APIM injects on every request. This demonstrates the target-state architecture where domain services are isolated from identity concerns entirely. It is reachable only from within the abc-net Docker network.',
      dataFlow: [
        'APIM injects x-user-id, x-user-email, x-user-tier, x-accounts, x-authz-token',
        'Domain API reads headers via get_user_context(request) helper',
        'Account detail endpoints: defence-in-depth check that account_id is in x-accounts',
        'Transfer endpoint: validates account ownership then returns PENDING status',
        'Reports/transactions: available based on tier — but OPA already enforced tier gating',
        'Admin endpoints: return mock data — OPA already verified admin tier',
        'All responses include gateway header for traceability',
      ],
      keyFacts: [
        'Zero auth code — domain logic only',
        'Trust model: APIM-injected headers are trusted (network-level enforcement)',
        'x-accounts header is a JSON array of account IDs the user owns',
        'Defence-in-depth: account detail endpoints double-check ownership in the header',
        'Port 8002 — not exposed externally; only accessible via APIM sim on abc-net',
        'GET /api/health is public (bypasses APIM by being in PUBLIC_PATHS)',
        '10 endpoints covering profile, accounts, transfer, reports, transactions, admin',
      ],
      files: ['domain-api/src/main.py', 'domain-api/requirements.txt', 'domain-api/Dockerfile'],
      technology: ['FastAPI', 'Python 3', 'Mock transaction data'],
    },
  },

  // ── Service: Portal API
  {
    id: 'portalapi',
    label: 'Portal API',
    sublabel: 'FastAPI · port 8004',
    type: 'service',
    icon: DnsIcon,
    detail: {
      description:
        'The Portal API is the FastAPI backend purpose-built for the React wealth portal SPA. Like the Domain API, it contains zero authentication code — it trusts APIM-injected headers. It exposes richer portal-oriented endpoints: dashboard summary with portfolio gain calculations, full account detail with cost basis, chart data for Recharts, and audit log for the admin panel.',
      dataFlow: [
        'React SPA calls api.get("/portal-api/dashboard") with session cookie',
        'Caddy routes /portal-api/* through oauth2-proxy then APIM sim',
        'APIM injects x-user-id, x-user-tier, x-accounts headers',
        'Portal API reads context via get_ctx(request)',
        'require_tier() helper raises 403 if tier not in allowed set',
        'Dashboard aggregates account values, calculates total gain, builds PieChart data',
        'Performance endpoint returns 12-month rolling chart data for Recharts LineChart',
      ],
      keyFacts: [
        '13 endpoints under /portal-api/ prefix',
        'require_tier("premium","admin") enforced in Python as defence-in-depth',
        'OPA already enforced tier gating at gateway — Python check is redundant safety net',
        'AUDIT_EVENTS list simulates a compliance audit log with 12 real events',
        'Transfer endpoint accepts TransferRequest pydantic model (amount + to_account)',
        'Display names mapped: abc.user1 -> Alex Chen, abc.user2 -> Jordan Rivera, etc.',
        'Performance data: 12 months of rolling portfolio value + benchmark comparison',
      ],
      files: ['portal-api/src/main.py', 'portal-api/requirements.txt', 'portal-api/Dockerfile'],
      technology: ['FastAPI', 'Pydantic', 'Python 3', 'Mock financial data'],
    },
  },

  // ── Service: Transfer flow
  {
    id: 'transfer',
    label: 'Transfer Endpoint',
    sublabel: 'POST /portal-api/accounts/{id}/transfer',
    type: 'service',
    icon: SwapHorizIcon,
    detail: {
      description:
        'Fund transfers demonstrate the full end-to-end authorization chain for a write operation. OPA rule 13 requires: method==POST, /portal-api/accounts/*/transfer path, tier in {premium,admin}, and account ownership. All four conditions must be true. Basic-tier users receive a 403 from OPA before the Portal API is ever reached.',
      dataFlow: [
        'User submits transfer form — React calls POST /portal-api/accounts/{id}/transfer',
        'oauth2-proxy validates session cookie; APIM pipeline runs',
        'APIM decodes JWT: checks user_tier is premium or admin',
        'APIM fetches accounts; builds AuthZ JWT with account claims',
        'OPA evaluates rule 13: method==POST, path matches, tier check, account ownership',
        'If OPA allows: APIM injects headers, proxies to Portal API',
        'Portal API double-checks account ownership, returns PENDING transfer ID',
      ],
      keyFacts: [
        'OPA rule 13 enforces 4 conditions simultaneously',
        'Basic-tier users receive 403 from APIM — Portal API never called',
        'Transfer ID format: TRF{unix_timestamp}',
        'Status: PENDING (no real money movement in demo)',
        'Source account must be in the user\'s claims',
        'Destination account: any valid account ID (no ownership check on destination)',
      ],
      files: ['portal-api/src/main.py', 'portal/src/pages/Transfer.jsx', 'docker/opa/policies/abc_authz.rego'],
      technology: ['FastAPI', 'OPA rule 13', 'APIM enforcement'],
    },
  },

  // ── Service: Rate Limiter
  {
    id: 'ratelimiter',
    label: 'Rate Limiter',
    sublabel: 'Redis sliding window · APIM step 6',
    type: 'service',
    icon: SpeedIcon,
    detail: {
      description:
        'The rate limiter in the APIM sim uses a Redis sorted-set sliding-window algorithm. Each user\'s request timestamps are stored in a sorted set keyed by user_id. On each request, timestamps older than 60 seconds are pruned, the count is checked, and the new timestamp is added — all in a single atomic Redis pipeline transaction to prevent race conditions.',
      dataFlow: [
        'APIM pipeline reaches step 6 — check_rate_limit(user_id, tier)',
        'Redis pipeline runs 4 commands atomically: ZREMRANGEBYSCORE, ZCARD, ZADD, EXPIRE',
        'ZREMRANGEBYSCORE removes timestamps older than now-60s from the sorted set',
        'ZCARD reads the count of requests in the last 60 seconds',
        'If count >= limit: return (False, 0) — APIM returns 429 with Retry-After header',
        'ZADD adds current timestamp; EXPIRE sets TTL to 61 seconds',
        'Admin tier (None limit): skip Redis entirely — return (True, 9999)',
      ],
      keyFacts: [
        'basic tier: 20 requests / 60-second window',
        'premium tier: 100 requests / 60-second window',
        'admin tier: unlimited (None = skip Redis check)',
        'm2m tier: 500 requests / 60-second window',
        'Redis key: ratelimit:{user_id} — sorted set of float timestamps',
        'Atomic pipeline prevents race conditions under concurrent requests',
        'Locust load test in locustfile.py can trigger 429 responses',
      ],
      files: ['apim-sim/src/main.py', 'locustfile.py', 'apim-policies/05-header-inject-rate-limit.xml'],
      technology: ['redis.asyncio', 'Sorted-set sliding window', 'Atomic pipeline', 'Redis ZRANGEBYSCORE'],
    },
  },
]

// ── Group items by category for display ───────────────────────────────────────
const GROUPS = [
  { title: 'Frontend', types: ['frontend'] },
  { title: 'Edge & BFF', types: ['edge', 'service'] },
  { title: 'Identity & Policy', types: ['auth', 'policy', 'store'] },
  { title: 'API Enforcement', types: ['orchestration'] },
]

// ── Sub-component: ArchCard ────────────────────────────────────────────────────
function ArchCard({ item, selected, onClick }) {
  const s  = TYPE_STYLE[item.type]
  const Ic = item.icon
  const isSel = selected === item.id

  return (
    <Card
      onClick={onClick}
      sx={{
        bgcolor: s.bg,
        border: `1px solid ${isSel ? s.dot : s.border}`,
        cursor: 'pointer',
        transition: 'all 0.15s',
        '&:hover': { borderColor: s.dot, transform: 'translateY(-2px)', boxShadow: 4 },
        outline: isSel ? `2px solid ${s.dot}` : 'none',
        height: '100%',
      }}
    >
      <CardContent sx={{ p: 2 }}>
        <Box display="flex" alignItems="flex-start" gap={1.5}>
          <Box
            sx={{
              width: 36, height: 36, borderRadius: 1, flexShrink: 0,
              bgcolor: `${s.dot}1a`, display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            <Ic sx={{ color: s.icon, fontSize: 20 }} />
          </Box>
          <Box flex={1} minWidth={0}>
            <Box display="flex" alignItems="center" gap={1} mb={0.3}>
              <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: s.dot, flexShrink: 0 }} />
              <Typography variant="caption" sx={{ color: s.icon, fontWeight: 700, fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                {s.badge}
              </Typography>
            </Box>
            <Typography variant="body2" sx={{ color: s.text, fontWeight: 700, lineHeight: 1.2, mb: 0.3 }}>
              {item.label}
            </Typography>
            <Typography variant="caption" sx={{ color: s.sub, fontSize: 10, fontFamily: 'monospace' }}>
              {item.sublabel}
            </Typography>
          </Box>
        </Box>
      </CardContent>
    </Card>
  )
}

// ── Sub-component: DetailPanel ────────────────────────────────────────────────
function DetailPanel({ item, onClose }) {
  if (!item) return null
  const s = TYPE_STYLE[item.type]
  const Ic = item.icon
  const d  = item.detail

  return (
    <Box sx={{ width: 380, p: 3, bgcolor: '#0b1120', height: '100%', overflowY: 'auto' }}>
      {/* Header */}
      <Box display="flex" alignItems="flex-start" justifyContent="space-between" mb={2}>
        <Box display="flex" alignItems="center" gap={1.5}>
          <Box sx={{ width: 40, height: 40, borderRadius: 1, bgcolor: `${s.dot}22`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Ic sx={{ color: s.icon, fontSize: 22 }} />
          </Box>
          <Box>
            <Chip label={s.badge} size="small" sx={{ bgcolor: `${s.dot}22`, color: s.icon, fontWeight: 700, fontSize: 10, height: 20, mb: 0.3 }} />
            <Typography variant="subtitle1" sx={{ color: s.text, fontWeight: 700, lineHeight: 1.1 }}>{item.label}</Typography>
            <Typography variant="caption" sx={{ color: s.sub, fontFamily: 'monospace', fontSize: 10 }}>{item.sublabel}</Typography>
          </Box>
        </Box>
        <IconButton size="small" onClick={onClose} sx={{ color: '#64748b', mt: -0.5 }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>

      <Divider sx={{ borderColor: '#1e293b', mb: 2 }} />

      {/* Description */}
      <Typography variant="body2" sx={{ color: '#94a3b8', lineHeight: 1.7, mb: 2 }}>
        {d.description}
      </Typography>

      {/* Data Flow */}
      <Typography variant="caption" sx={{ color: s.icon, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', mb: 1 }}>
        Data Flow
      </Typography>
      <Stack spacing={0.7} mb={2}>
        {d.dataFlow.map((step, i) => (
          <Box key={i} display="flex" gap={1} alignItems="flex-start">
            <Typography variant="caption" sx={{ color: s.dot, fontWeight: 700, fontFamily: 'monospace', minWidth: 18, lineHeight: 1.8 }}>
              {i + 1}.
            </Typography>
            <Typography variant="caption" sx={{ color: '#94a3b8', lineHeight: 1.7 }}>
              {step}
            </Typography>
          </Box>
        ))}
      </Stack>

      {/* Key Facts */}
      <Typography variant="caption" sx={{ color: s.icon, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', mb: 1 }}>
        Key Facts
      </Typography>
      <Stack spacing={0.5} mb={2}>
        {d.keyFacts.map((fact, i) => (
          <Box key={i} display="flex" gap={1} alignItems="flex-start">
            <Box sx={{ width: 4, height: 4, borderRadius: '50%', bgcolor: s.dot, mt: 0.8, flexShrink: 0 }} />
            <Typography variant="caption" sx={{ color: '#94a3b8', lineHeight: 1.7 }}>{fact}</Typography>
          </Box>
        ))}
      </Stack>

      {/* Design Decision */}
      {d.designDecision && (
        <>
          <Typography variant="caption" sx={{ color: s.icon, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', mb: 1 }}>
            Design Decision
          </Typography>
          <Box sx={{ bgcolor: `${s.dot}10`, border: `1px solid ${s.border}`, borderRadius: 1, p: 1.5, mb: 2 }}>
            <Typography variant="caption" sx={{ color: '#94a3b8', lineHeight: 1.7 }}>
              {d.designDecision}
            </Typography>
          </Box>
        </>
      )}

      {/* Source Files */}
      <Typography variant="caption" sx={{ color: s.icon, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', mb: 1 }}>
        Source Files
      </Typography>
      <Stack spacing={0.4} mb={2}>
        {d.files.map((f, i) => (
          <Typography key={i} variant="caption" sx={{ color: '#60a5fa', fontFamily: 'monospace', fontSize: 10 }}>
            {f}
          </Typography>
        ))}
      </Stack>

      {/* Technology */}
      <Typography variant="caption" sx={{ color: s.icon, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', mb: 1 }}>
        Technology
      </Typography>
      <Box display="flex" flexWrap="wrap" gap={0.7}>
        {d.technology.map((t, i) => (
          <Chip key={i} label={t} size="small" sx={{ bgcolor: '#1e293b', color: '#94a3b8', fontSize: 10, height: 20 }} />
        ))}
      </Box>
    </Box>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function ArchitecturePage() {
  const [selected, setSelected] = useState(null)
  const selectedItem = ITEMS.find(i => i.id === selected) ?? null

  const allServices  = ITEMS.filter(i => i.type === 'service')
  const allByType    = (types) => ITEMS.filter(i => types.includes(i.type))

  return (
    <Box sx={{ display: 'flex', height: 'calc(100vh - 64px)', overflow: 'hidden' }}>
      {/* ── Main content ─────────────────────────────────────────── */}
      <Box sx={{ flex: 1, overflowY: 'auto', p: 3, bgcolor: '#080f1a' }}>
        {/* Page header */}
        <Box mb={3}>
          <Typography variant="h4" fontWeight={700} sx={{ color: '#f1f5f9' }}>
            Architecture
          </Typography>
          <Typography variant="body2" sx={{ color: '#64748b', mt: 0.5 }}>
            End-to-end system architecture — services, data flows &amp; design decisions. Click any card for details.
          </Typography>
        </Box>

        {/* Request flow banner */}
        <Box sx={{ bgcolor: '#0d1b2a', border: '1px solid #1e3a5f', borderRadius: 2, p: 2, mb: 3 }}>
          <Typography variant="caption" sx={{ color: '#38bdf8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', mb: 1 }}>
            Request Flow (browser to domain service)
          </Typography>
          <Box sx={{ fontFamily: 'monospace', fontSize: 11, color: '#64748b', display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            {['Browser', 'Caddy :80', 'oauth2-proxy :4180', 'APIM Sim :8003', 'OPA :8181', 'Accounts API :8000', 'Domain/Portal API'].map((n, i, arr) => (
              <Box key={i} display="flex" alignItems="center" gap={1}>
                <Box sx={{ px: 1, py: 0.3, bgcolor: '#1e293b', borderRadius: 0.5, color: '#94a3b8' }}>{n}</Box>
                {i < arr.length - 1 && <Box sx={{ color: '#334155' }}>{'→'}</Box>}
              </Box>
            ))}
          </Box>
        </Box>

        {/* Frontend Row */}
        <SectionLabel label="Frontend" />
        <Grid container spacing={2} mb={3}>
          {allByType(['frontend']).map(item => (
            <Grid item xs={12} sm={6} md={4} key={item.id}>
              <ArchCard item={item} selected={selected} onClick={() => setSelected(item.id === selected ? null : item.id)} />
            </Grid>
          ))}
        </Grid>

        {/* Edge & BFF Row */}
        <SectionLabel label="Edge, BFF & Session" />
        <Grid container spacing={2} mb={3}>
          {allByType(['edge', 'store']).map(item => (
            <Grid item xs={12} sm={6} md={4} key={item.id}>
              <ArchCard item={item} selected={selected} onClick={() => setSelected(item.id === selected ? null : item.id)} />
            </Grid>
          ))}
          {ITEMS.filter(i => i.id === 'oauth2proxy').map(item => (
            <Grid item xs={12} sm={6} md={4} key={item.id}>
              <ArchCard item={item} selected={selected} onClick={() => setSelected(item.id === selected ? null : item.id)} />
            </Grid>
          ))}
        </Grid>

        {/* Identity & Policy */}
        <SectionLabel label="Identity & Policy" />
        <Grid container spacing={2} mb={3}>
          {allByType(['auth', 'policy']).map(item => (
            <Grid item xs={12} sm={6} md={4} key={item.id}>
              <ArchCard item={item} selected={selected} onClick={() => setSelected(item.id === selected ? null : item.id)} />
            </Grid>
          ))}
        </Grid>

        {/* APIM Pipeline */}
        <SectionLabel label="APIM Enforcement Pipeline" />
        <Grid container spacing={2} mb={3}>
          {allByType(['orchestration']).map(item => (
            <Grid item xs={12} sm={6} md={4} key={item.id}>
              <ArchCard item={item} selected={selected} onClick={() => setSelected(item.id === selected ? null : item.id)} />
            </Grid>
          ))}
          {ITEMS.filter(i => ['ratelimiter'].includes(i.id)).map(item => (
            <Grid item xs={12} sm={6} md={4} key={item.id}>
              <ArchCard item={item} selected={selected} onClick={() => setSelected(item.id === selected ? null : item.id)} />
            </Grid>
          ))}
        </Grid>

        {/* Backend Services */}
        <SectionLabel label="Backend Domain Services" />
        <Grid container spacing={2} mb={3}>
          {ITEMS.filter(i => ['accounts', 'domain', 'portalapi', 'transfer'].includes(i.id)).map(item => (
            <Grid item xs={12} sm={6} md={4} key={item.id}>
              <ArchCard item={item} selected={selected} onClick={() => setSelected(item.id === selected ? null : item.id)} />
            </Grid>
          ))}
        </Grid>
      </Box>

      {/* ── Detail Drawer ─────────────────────────────────────────── */}
      <Drawer
        anchor="right"
        open={!!selectedItem}
        onClose={() => setSelected(null)}
        variant="persistent"
        sx={{ '& .MuiDrawer-paper': { position: 'relative', border: 'none' } }}
      >
        <DetailPanel item={selectedItem} onClose={() => setSelected(null)} />
      </Drawer>
    </Box>
  )
}

function SectionLabel({ label }) {
  return (
    <Typography variant="caption" sx={{ color: '#334155', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1.5, display: 'block', mb: 1.5, fontSize: 10 }}>
      {label}
    </Typography>
  )
}
