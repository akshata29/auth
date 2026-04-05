# ABC Security Architecture Demo

A working, fully-local demonstration of the proposed ABC security architecture.
Every component is real — no mocks. The same containers and policies run identically
in Azure with Cloudflare in front.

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
