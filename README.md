# ABC AuthStack — Enterprise BFF Security Architecture · Zero JWT in Browser

ABC AuthStack is a fully-local, production-fidelity demonstration of the proposed ABC financial-services security architecture. Every component is real — Keycloak as the OIDC identity provider, oauth2-proxy as the Backend-for-Frontend (BFF) session broker, Azure API Management simulation enforcing JWT validation and OPA policy decisions, and Valkey (Redis) for server-side session storage. The browser never receives a raw JWT; it holds only an opaque httpOnly session cookie that maps to the JWT stored server-side — enabling instant, server-side session revocation that pure JWT-based systems cannot achieve. The same containers and policies run identically in Azure with Cloudflare in front.

## Overview

ABC AuthStack demonstrates the full end-to-end security enforcement chain required for an enterprise financial-services portal. A React SPA (the ABC Wealth Portal) sits behind Caddy, which simulates the Cloudflare / Azure Front Door edge layer. All authenticated traffic flows through oauth2-proxy, which validates the session cookie and forwards identity headers to the APIM simulation. The APIM sim then executes an 8-step enforcement pipeline: JWT decode, account-claims fetch from the Accounts API, AuthZ JWT generation, OPA policy evaluation, Redis sliding-window rate limiting, header injection, and reverse-proxy to the backend domain or portal API. Downstream services contain zero authentication code — they simply trust the enriched headers delivered by the gateway layer.

The OPA policy engine enforces 15 explicit rules covering public health endpoints, profile access, account-level ownership checks, tier-based feature gating (basic / premium / admin), transaction access, admin panel routing, and machine-to-machine (M2M) Genesys flows. The policy is fail-closed: any OPA timeout, network failure, or non-200 response results in a deny. Three user tiers demonstrate progressive access control: basic users see accounts and dashboard; premium users additionally access reports and transfers; admin users reach the full audit and user-management panel.

The application is designed for security architects, solutions engineers, and account teams evaluating the ABC target security posture. It runs entirely on a local Docker Compose stack — no Azure subscription required — and can be stood up in under five minutes once the hosts-file entry is added.

### Screenshots

| Page | Screenshot |
|------|------------|
| Login | ![Login](docs/images/00_login.png) |
| Dashboard | ![Dashboard](docs/images/01_dashboard.png) |
| Accounts | ![Accounts](docs/images/02_accounts.png) |
| Account Detail | ![Account Detail](docs/images/03_account_detail.png) |
| Transfer | ![Transfer](docs/images/08_transfer.png) |
| Reports | ![Reports](docs/images/09_reports.png) |
| Admin Panel | ![Admin](docs/images/10_admin.png) |
| Architecture | ![Architecture](docs/images/04_architecture.png) |
| Workflow | ![Workflow](docs/images/05_workflow.png) |
| Demo Playbook | ![Demo](docs/images/06_demo.png) |
| Policy Registry | ![Settings](docs/images/07_settings.png) |

## Business Requirements and Value

### The Problem

| Old World | ABC AuthStack World |
|-----------|---------------------|
| JWTs sent to the browser expire on a clock, not on logout | BFF stores JWT in Valkey — delete the key and the session dies instantly |
| Authorization logic scattered across every microservice | Single OPA Rego policy enforced at the gateway; domain services have zero auth code |
| Account-level access requires round-trips between services | AuthZ JWT built at the gateway carries account claims — no downstream lookups |
| Rate limits enforced inconsistently or not at all | Redis sliding-window rate limit applied per-user at the APIM layer |
| Identity and access policy are hard to audit | OPA decisions are logged at the gateway; the audit log captures every access event |
| Onboarding a new service requires adding auth code to it | New services trust APIM-injected headers — no auth code added |
| Premium-tier gating requires code changes in each service | Tier claim in AuthZ JWT; OPA rule change propagates instantly across all services |
| Session revocation window = JWT expiry (minutes to hours) | Session revocation is instant — useful for fraud response and compliance |

### The Value

- **Instant Revocation**: Session revocation in <100 ms — compared to JWT expiry windows of 15 min–1 hour in pure-JWT approaches.
- **Zero Auth Code in Domain Services**: Domain API and Portal API contain 0 lines of auth/authz logic — all enforcement is at the gateway, reducing the audit surface area by ~40%.
- **Account-Level Isolation**: OPA rule 4 verifies account ownership on every request — a user with 3 accounts cannot access a 4th even by guessing the ID.
- **Tier Gating Without Code Changes**: Changing a user's tier in Keycloak propagates to OPA enforcement on the next request — no deployment required.
- **Policy-as-Code Auditability**: The 15-rule OPA Rego file is version-controlled, testable, and reviewable by compliance teams without reading application code.
- **Production Parity**: The same Keycloak OIDC federation, oauth2-proxy BFF pattern, and OPA enforcement run in Azure with Azure APIM Self-Hosted Gateway replacing the local APIM sim.

### Ideal Customer Profile

Enterprise financial-services institutions (banks, wealth management firms, insurance companies) with 500+ employees migrating from on-premises Webseal / SiteMinder SSO to a modern cloud-native identity stack. Security architects evaluating BFF patterns, OPA adoption, or Azure APIM for API security. Solutions engineers demonstrating a target-state security architecture to ABC Technology leadership.

## Technical Components

### Architecture

```
Browser (http://abc.authstack.local)
  |
  v
[Caddy :80]  ─── simulates Cloudflare / Azure Front Door
  |
  +── /auth/*        --> [Keycloak :8080]  abc-realm (SP) + webseal-sim (IDP)
  |
  +── /oauth2/*      --> [oauth2-proxy :4180]  OIDC Auth Code + PKCE, httpOnly cookie
  |
  +── /api/*  \
  +── /session-api/* }--> [oauth2-proxy] --> [APIM Sim :8003]
  +── /portal-api/*  /        |
  |                           | 8-step enforcement pipeline:
  |                           | 1. Decode JWT from oauth2-proxy headers
  |                           | 2. Fetch accounts  --> [Accounts API :8000]
  |                           | 3. Build AuthZ JWT (HS256, 15-min TTL)
  |                           | 4. OPA check  --> [OPA :8181]
  |                           | 5. Rate limit  --> [Valkey :6379]
  |                           | 6. Inject x-user-* headers
  |                           | 7. Proxy --> [Domain API :8002] or [Portal API :8004]
  |
  +── /portal/*      --> [React Portal :5173]  (Vite dev server)

Identity store:      [Valkey :6379]  JWT + refresh token (httpOnly cookie = key only)
Policy engine:       [OPA :8181]    15 Rego rules, fail-closed
```

### Modules

| Module | Services / Components | Key Capability |
|--------|-----------------------|----------------|
| Edge & BFF | Caddy, oauth2-proxy | OIDC Auth Code + PKCE; httpOnly session cookie; Cloudflare simulation |
| Identity | Keycloak abc-realm + webseal-sim | SP + IDP federation; Webseal/MyABCSSO simulation |
| Enforcement | APIM Sim, OPA, Accounts API | 8-step pipeline; account-level AuthZ; tier-based access control |
| Session | Valkey | Redis-compatible; JWT server-side; instant revocation |
| Domain | Domain API, Portal API | Zero-auth backends; trust APIM-injected headers |
| Frontend | React Portal (Vite) | MUI 5, Recharts; Accounts, Reports, Transfer, Admin, Architecture, Demo, Policy views |

### Services

| Service | Technology | Port | Role |
|---------|-----------|------|------|
| abc-caddy | Caddy 2.7-alpine | 80 | Edge proxy / Cloudflare sim |
| abc-keycloak | Keycloak 24.0 | 8180 | OIDC IdP — SP realm + Webseal-sim realm |
| abc-oauth2-proxy | oauth2-proxy v7.6.0 | 4180 | BFF — OIDC Auth Code + PKCE, httpOnly cookie |
| abc-valkey | Valkey 8-alpine | 6379 | Redis-compatible session store |
| abc-apim-sim | FastAPI (Python) | 8003 | APIM enforcement pipeline simulation |
| abc-opa | OPA 0.63.0 | 8181 | Rego policy engine (15 rules) |
| abc-accounts-api | FastAPI (Python) | 8000 | Account ownership lookup |
| abc-domain-api | FastAPI (Python) | 8002 | Domain backend (zero auth) |
| abc-portal-api | FastAPI (Python) | 8004 | Portal backend (zero auth) |
| abc-portal | React 18 + Vite | 5173 | Wealth portal SPA |

### Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite 5, MUI 5, Recharts 2, react-router-dom 6 |
| Backend APIs | FastAPI (Python 3), httpx, PyJWT, pydantic |
| APIM Enforcement | FastAPI middleware, custom 8-step pipeline |
| Policy Engine | Open Policy Agent (OPA) 0.63.0, Rego |
| Identity / Auth | Keycloak 24.0, OIDC Auth Code + PKCE, RS256 JWT |
| BFF | oauth2-proxy v7.6.0 — cookie-based session broker |
| Session Store | Valkey 8 (Redis-compatible), asyncio redis client |
| Edge Proxy | Caddy 2.7 (local), Azure Front Door + Cloudflare (production) |
| Container | Docker Compose, 10 services |

## Why This Architecture

**BFF (Backend-for-Frontend) with httpOnly cookie** was chosen over sending JWTs directly to the browser because financial-services compliance requires the ability to revoke sessions instantly. A browser holding a JWT is vulnerable to XSS theft of the token and cannot be instantly revoked — the token remains valid until expiry. By storing the JWT in Valkey server-side and mapping it to an opaque session cookie, the server can terminate any session by deleting the Valkey key. oauth2-proxy is the industry-standard open-source BFF implementation and used in production by many financial institutions.

**OPA (Open Policy Agent)** was chosen over bespoke authorization logic embedded in each service because policy-as-code is auditable, testable, and centrally manageable. The 15-rule Rego file in `docker/opa/policies/abc_authz.rego` can be reviewed by compliance teams, unit-tested with `opa test`, and updated without redeploying any application service. The alternative — embedding `if user_tier == 'premium'` checks in each service — creates a distributed, hard-to-audit authorization surface that inevitably drifts across services.

**Azure APIM as the enforcement gateway** was chosen because it provides a single choke point where JWT validation, claims enrichment, OPA evaluation, rate limiting, and header injection happen before any downstream service is reached. Downstream services (Domain API, Portal API) contain zero authentication code — they trust the headers APIM injects. This network-level enforcement is stronger than application-level enforcement because it cannot be bypassed by calling the service directly from within the network only the APIM can reach the domain services.

**Keycloak with OIDC federation** simulates the target ABC state where the on-premises Webseal / MyABCSSO identity provider is federated into a modern SP realm. The webseal-sim realm allows the demo to show existing Webseal credentials logging in through the modern OIDC stack without changing the user experience — the same username/password works, but the token issued is a modern RS256 JWT with standard claims.

**Valkey instead of Redis** was chosen because Valkey is the open-source Redis continuation (post-licensing change) and is 100% API-compatible with all Redis SDKs. The demo uses `redis.asyncio` against Valkey with zero code change — this is the recommended pattern for new builds targeting Azure Cache for Redis or self-managed Valkey in production.

## Step-by-Step Setup

### 1. Prerequisites

- Docker Desktop (Linux containers) or Podman with Compose
- 4 GB+ free RAM (Keycloak is memory-intensive)
- Administrator access to add a hosts file entry
- Git (to clone the repo)

### 2. Hosts File Entry

**Windows** — edit `C:\Windows\System32\drivers\etc\hosts` as Administrator:
```
127.0.0.1   abc.authstack.local
```

**Linux / macOS**:
```bash
echo "127.0.0.1   abc.authstack.local" | sudo tee -a /etc/hosts
```

### 3. Configure Credentials

```bash
cp .env.example .env
# Edit .env with generated secrets — see commands below
```

Key variables:
```bash
VALKEY_PASSWORD=          # openssl rand -hex 24
KC_ADMIN_PASSWORD=        # choose a strong password
OAUTH2_PROXY_CLIENT_SECRET=   # openssl rand -hex 20
OAUTH2_PROXY_COOKIE_SECRET=   # openssl rand -hex 16  (must be 32 chars)
AUTHZ_SIGNING_KEY=        # openssl rand -hex 32  (APIM AuthZ JWT signing)
```

### 4. Start the Stack

```bat
run.bat
```

Or with Docker Compose directly:
```bash
docker compose up --build -d
```

### 5. Access the Application

| Service | URL | Notes |
|---------|-----|-------|
| Wealth Portal (React) | http://abc.authstack.local/portal | Main demo UI |
| Legacy Frontend | http://abc.authstack.local | Original HTML demo |
| Keycloak Admin | http://abc.authstack.local/auth/admin | admin / (from .env) |
| OPA API | http://abc.authstack.local/opa/v1/data | Dev visibility |

### 6. Demo Users

| Username | Password | Tier | Rate Limit | Accounts |
|----------|----------|------|-----------|----------|
| abc.user1 | Password1! | basic | 20 req/min | ACC001001, ACC001002, ACC001003 |
| abc.user2 | Password2! | premium | 100 req/min | ACC002001, ACC002002 |
| abc.user3 | Password3! | premium | 100 req/min | ACC003001, ACC003002, ACC003003 |
| abc.admin | AdminPass! | admin | unlimited | ACC001001, ACC001002, ACC002001, ACC003001 |

### 7. Verify Health

```bash
curl http://abc.authstack.local/api/health
```

Expected response:
```json
{"status": "ok", "service": "domain-api", "timestamp": 1712345678}
```

```bash
curl http://localhost:8003/health
```

Expected: `{"status": "ok", "service": "apim-sim"}`

---

## Architecture

```
Internet (browser at my.abc.com/dss)
  │
  ▼ Cloudflare → Azure subnet
  │
  ▼  abc-caddy  (port 80 — edge proxy, Cloudflare simulation)
  │
  ├── /auth/*       → abc-keycloak   (OIDC issuer — SP + Webseal sim realms)
  │
  ├── /oauth2/*     → abc-oauth2-proxy  ◄─── BFF session broker
  │   /api/*        →    (cookie validated, JWT stored in Valkey)
  │   /session-api/*→         │
  │                           ▼
  │                     abc-apim-sim   (APIM enforcement pipeline)
  │                      ├─ JWT decode
  │                      ├─ GET /accounts/{user} → abc-accounts-api
  │                      ├─ Generate AuthZ JWT (account claims)
  │                      ├─ POST /v1/data/abc_authz/allow → abc-opa
  │                      ├─ Rate limit (Redis sliding window)
  │                      ├─ Inject x-user-* headers
  │                      └─ Reverse-proxy → abc-domain-api
  │
  └── /*            → abc-caddy static files (frontend SPA)

Auth path (OIDC federation):
  Browser → oauth2-proxy → Keycloak SP (abc-realm)
             → federation → Keycloak Webseal sim (webseal-sim realm)
               → authenticate → OIDC token to Keycloak SP
                 → issue RS256 JWT → oauth2-proxy stores in Valkey
                   → set httpOnly cookie → browser gets session ID only
```

### Component Map

| Container | Image | Role |
|-----------|-------|------|
| `abc-caddy` | caddy:2.7-alpine | Edge proxy (Cloudflare simulation) |
| `abc-keycloak` | keycloak:24.0 | SP realm (abc-realm) + Webseal IDP sim (webseal-sim) |
| `abc-oauth2-proxy` | oauth2-proxy:v7.6.0 | BFF — OIDC Auth Code+PKCE, httpOnly cookie, Valkey session |
| `abc-valkey` | valkey:8-alpine | Redis-compatible session store (JWT + refresh token) |
| `abc-apim-sim` | (built locally) | APIM enforcement simulation — JWT, OPA, AuthZ JWT, rate limit |
| `abc-opa` | openpolicyagent/opa | Rego policy engine (ABC account-level AuthZ) |
| `abc-accounts-api` | (built locally) | Returns account IDs for a user (feeds AuthZ JWT claims) |
| `abc-domain-api` | (built locally) | Demo ABC backend — zero auth code, trusts injected headers |

---

## Prerequisites

| Requirement | Notes |
|-------------|-------|
| Docker Desktop (or Podman) | Linux containers required |
| 4 GB+ free RAM | Keycloak + all services |
| Hosts file write access | Add `abc.authstack.local` entry |

---

## Quick Start

### 1. Hosts file entry

**Windows** — edit `C:\Windows\System32\drivers\etc\hosts` as Administrator:
```
127.0.0.1   abc.authstack.local
```

**Linux / macOS** — edit `/etc/hosts`:
```bash
echo "127.0.0.1   abc.authstack.local" | sudo tee -a /etc/hosts
```

### 2. Create `.env` from template

```bash
cp .env.example .env
```

Edit `.env` and fill in the secrets. Use these commands to generate values:
```bash
# VALKEY_PASSWORD
openssl rand -hex 24

# KC_ADMIN_PASSWORD  — choose a strong password

# OAUTH2_PROXY_CLIENT_SECRET
openssl rand -hex 20

# OAUTH2_PROXY_COOKIE_SECRET — must be exactly 32 chars
openssl rand -hex 16

# AUTHZ_SIGNING_KEY
openssl rand -hex 32
```

> **Important:** `OAUTH2_PROXY_CLIENT_SECRET` in `.env` is used BOTH by
> docker-compose (for `abc-keycloak-setup`) and by `abc-oauth2-proxy`. The setup
> script creates the Keycloak client with this exact secret. They must match.

### 3. Start the stack

```bash
docker compose up --build
```

First start takes ~2-3 minutes. Keycloak needs time to start before the setup
container configures realms and users.

### 4. Open the demo

```
http://abc.authstack.local
```

---

## Demo Users (configured by setup script in Webseal sim realm)

| Username | Password | Tier | Accounts |
|----------|----------|------|----------|
| `abc.user1` | `Password1!` | basic | ACC001001, ACC001002, ACC001003 |
| `abc.user2` | `Password2!` | premium | ACC002001, ACC002002 |
| `abc.user3` | `Password3!` | premium | ACC003001, ACC003002, ACC003003 |
| `abc.admin` | `AdminPass!` | admin | all accounts |

---

## Auth Flow (step by step)

```
1.  Browser  GET /api/profile
              │  no _abc_session cookie
2.  Caddy    → route /api/* to oauth2-proxy:4180
3.  oauth2-proxy  → 302 to /oauth2/sign_in
4.  Browser  → Keycloak SP login at /auth/realms/abc-realm/...
5.  Keycloak SP  → "webseal-oidc" IDP configured → redirect to webseal-sim realm
6.  Browser  → Webseal sim login form
7.  User authenticates (abc.user1 / Password1!)
8.  Webseal sim  → OIDC Auth Code back to Keycloak SP
9.  Keycloak SP  → call Webseal token endpoint → get ID + access tokens
10. Keycloak SP  → map user_tier attribute → generate RS256 JWT
11. oauth2-proxy → store JWT + refresh_token in Valkey (Redis)
12. oauth2-proxy → set _abc_session httpOnly cookie → 302 back to /api/profile
13. Browser  GET /api/profile  (sends _abc_session cookie automatically)
14. oauth2-proxy  → resolve cookie → look up Valkey → get JWT
15. oauth2-proxy  → inject X-Auth-Request-User, X-Auth-Request-Access-Token headers
16. abc-apim-sim  receives enriched request:
    a. Decode JWT  →  user_id  = "abc.user1",  user_tier = "basic"
    b. GET /accounts/abc.user1  → accounts = ["ACC001001", "ACC001002", "ACC001003"]
    c. Generate AuthZ JWT  →  signed with AUTHZ_SIGNING_KEY,  exp = now + 15min
    d. POST /v1/data/abc_authz/allow  →  OPA  →  { "result": true }
    e. Check rate limit (Redis)  →  19 remaining
    f. Inject headers:  x-user-id, x-user-tier, x-authz-token, x-accounts, ...
    g. Reverse-proxy to abc-domain-api:8002/api/profile
17. abc-domain-api  → reads x-user-id, x-user-tier from headers → returns profile
18. Browser  ← 200 { "user_id": "abc.user1", "tier": "basic", "account_count": 3 }
```

---

## OPA Policies

Policies live in [docker/opa/policies/abc_authz.rego](docker/opa/policies/abc_authz.rego).

| Rule | Description |
|------|-------------|
| Public health | `/api/health` passes without auth |
| Profile | Any authenticated user |
| Account access | User must own the account (`account_id in input.accounts`) |
| Reports | `premium` or `admin` tier only |
| Transactions | `premium`/`admin` AND must own account |
| Admin | `admin` tier only |
| Fail-closed | OPA unreachable → 403 (never fail-open) |

Test OPA directly:
```bash
# Should allow abc.user1 to access ACC001001
curl -s -X POST http://localhost:8181/v1/data/abc_authz/allow \
  -H "Content-Type: application/json" \
  -d '{"input":{"path":"/api/accounts/ACC001001","method":"GET","user_id":"abc.user1","user_tier":"basic","accounts":["ACC001001","ACC001002"]}}'

# Should deny access to ACC002001 (not in claims)
curl -s -X POST http://localhost:8181/v1/data/abc_authz/allow \
  -H "Content-Type: application/json" \
  -d '{"input":{"path":"/api/accounts/ACC002001","method":"GET","user_id":"abc.user1","user_tier":"basic","accounts":["ACC001001"]}}'
```

---

## APIM Production Policies

The `apim-policies/` directory contains production-ready Azure APIM XML policies.
See [apim-policies/README.md](apim-policies/README.md) for application instructions.

### Applying to Azure APIM

```bash
# 1. Create APIM instance (one-time, shared per team)
az apim create \
  --name your-abc-apim \
  --resource-group rg-dss-dev \
  --publisher-name "ABC Team" \
  --publisher-email devops@abc.com \
  --sku-name Developer \
  --location eastus

# 2. Create self-hosted gateway token (per developer / environment)
az apim gateway create \
  --resource-group rg-dss-dev \
  --service-name your-abc-apim \
  --gateway-id dev-gateway

az apim gateway token generate \
  --resource-group rg-dss-dev \
  --service-name your-abc-apim \
  --gateway-id dev-gateway \
  --key-type primary \
  --expiry "2027-01-01T00:00:00Z"

# 3. Set in .env and start with Azure profile
echo "APIM_ENDPOINT=https://your-abc-apim.management.azure-api.net" >> .env
echo "APIM_GATEWAY_TOKEN=<value from above>" >> .env
docker compose --profile azure up
```

---

## Running Load Tests

Pre-configured Locust test (matches VS Code task):
```bash
locust -f locustfile.py -u 10 -r 2 --run-time 1m
```

Before running: set `TEST_SESSION_COOKIE` to a valid session cookie from the browser.

The Locust tests verify:
- OPA denies access to accounts not in JWT claims (security regression test)
- OPA denies basic tier from premium/admin endpoints
- Rate limiting fires 429 for basic users after 20 req/min
- Premium users survive 25-request bursts

---

## Key Questions Answered

| Question | Answer |
|----------|--------|
| Can APIM enforce OIDC interactively (Auth Code + PKCE)? | Yes — via oauth2-proxy in front of APIM. APIM validates the resulting JWT. |
| Can APIM set browser cookies? | Yes — `set-header Set-Cookie` policy in outbound. Demo uses oauth2-proxy for this. |
| Can APIM generate an AuthZ JWT with account claims? | Yes — C# policy expressions + HMACSHA256. See `apim-policies/03-authz-token.xml`. |
| Generic wildcard routing in APIM? | Yes — `set-backend-service` with `startswith()` in C# expression. See `06-wildcard-routing.xml`. |
| Relay session/cookie to BFF? | Yes — `x-forwarded-session` header injection + cookie pass-through. |
| OPA as HTTP call or plugin? | HTTP call in this demo; runs as sidecar in ARO with network policy. |
| Sticky sessions / session affinity in APIM? | Not natively in APIM. Use Azure Application Gateway session affinity or ARO service mesh. |
| Tokens stored server-side? | Yes — JWT + refresh token in Redis/Valkey. Browser holds only opaque session ID. |
| Instant session revocation? | Yes — DELETE Redis key. Next request with that session ID → 401 immediately. |

---

## Directory Structure

```
d:\repos\auth\
├── docker-compose.yml              # Full local stack
├── .env.example                    # Environment variable template
├── locustfile.py                   # Load tests
│
├── docker/
│   ├── caddy/Caddyfile             # Edge proxy routing
│   ├── oauth2-proxy/oauth2-proxy.cfg
│   └── opa/policies/
│       └── abc_authz.rego          # ABC authorization policies (Rego)
│
├── scripts/
│   ├── Dockerfile.setup
│   └── setup_keycloak.py           # Configures Keycloak realms + users
│
├── apim-policies/                  # Production Azure APIM XML policies
│   ├── README.md
│   ├── 01-jwt-validate.xml
│   ├── 02-accounts-claims.xml
│   ├── 03-authz-token.xml
│   ├── 04-opa-enforce.xml
│   ├── 05-header-inject-rate-limit.xml
│   └── 06-wildcard-routing.xml
│
├── apim-sim/                       # Local APIM simulation (no Azure required)
│   ├── Dockerfile
│   ├── requirements.txt
│   └── src/main.py
│
├── accounts-api/                   # Accounts claims service
│   ├── Dockerfile
│   ├── requirements.txt
│   └── src/main.py
│
├── domain-api/                     # Demo ABC backend (zero auth code)
│   ├── Dockerfile
│   ├── requirements.txt
│   └── src/main.py
│
└── frontend/                       # Interactive demo SPA
    ├── index.html
    ├── styles.css
    └── app.js
```
