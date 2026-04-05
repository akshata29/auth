/**
 * DemoPage.jsx
 * Interactive demo playbook — walks through the 7 ABC AuthStack demo scenarios.
 * Each Act represents a key security scenario from DEMO-GUIDE.md.
 * Includes Executive Mode toggle that hides technical details.
 */

import { useState } from 'react'
import {
  Alert, Box, Card, CardContent, Chip, Divider, Grid,
  IconButton, Switch, Tab, Tabs, Tooltip, Typography, Stack,
} from '@mui/material'
import ArrowBackIcon        from '@mui/icons-material/ArrowBack'
import ArrowForwardIcon     from '@mui/icons-material/ArrowForward'
import LockIcon             from '@mui/icons-material/Lock'
import ShieldIcon           from '@mui/icons-material/Shield'
import BarChartIcon         from '@mui/icons-material/BarChart'
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings'
import SpeedIcon            from '@mui/icons-material/Speed'
import PowerOffIcon         from '@mui/icons-material/PowerOff'
import BlockIcon            from '@mui/icons-material/Block'
import PersonIcon           from '@mui/icons-material/Person'
import PlayCircleIcon       from '@mui/icons-material/PlayCircle'

// ── Act colour palettes ───────────────────────────────────────────────────────
const C_CYAN   = { text: '#22d3ee', border: '#22d3ee44', bg: '#071b22', badge: '#0e3748', dot: '#22d3ee', tabActive: '#22d3ee', tabInactive: '#334155', highlight: '#22d3ee22', gateBg: '#1a0d00', bizBg: '#030f1a', outputText: '#67e8f9' }
const C_BLUE   = { text: '#60a5fa', border: '#60a5fa44', bg: '#060f1f', badge: '#0c2040', dot: '#60a5fa', tabActive: '#60a5fa', tabInactive: '#334155', highlight: '#60a5fa22', gateBg: '#1a0d00', bizBg: '#030b18', outputText: '#93c5fd' }
const C_EMERALD= { text: '#34d399', border: '#34d39944', bg: '#031812', badge: '#063322', dot: '#34d399', tabActive: '#34d399', tabInactive: '#334155', highlight: '#34d39922', gateBg: '#1a0d00', bizBg: '#020f0a', outputText: '#6ee7b7' }
const C_YELLOW = { text: '#facc15', border: '#facc1544', bg: '#1a1400', badge: '#382900', dot: '#facc15', tabActive: '#facc15', tabInactive: '#334155', highlight: '#facc1522', gateBg: '#1a0d00', bizBg: '#100d00', outputText: '#fde68a' }
const C_ORANGE = { text: '#fb923c', border: '#fb923c44', bg: '#1a0a00', badge: '#3a1900', dot: '#fb923c', tabActive: '#fb923c', tabInactive: '#334155', highlight: '#fb923c22', gateBg: '#1a0d00', bizBg: '#120700', outputText: '#fdba74' }
const C_VIOLET = { text: '#a78bfa', border: '#a78bfa44', bg: '#110720', badge: '#261050', dot: '#a78bfa', tabActive: '#a78bfa', tabInactive: '#334155', highlight: '#a78bfa22', gateBg: '#1a0d00', bizBg: '#0a0418', outputText: '#c4b5fd' }
const C_RED    = { text: '#f87171', border: '#f8717144', bg: '#1a0505', badge: '#380f0f', dot: '#f87171', tabActive: '#f87171', tabInactive: '#334155', highlight: '#f8717122', gateBg: '#1a0d00', bizBg: '#120404', outputText: '#fca5a5' }

// ── Demo persona ──────────────────────────────────────────────────────────────
const PERSONA = {
  name:         'Alex Chen',
  role:         'Retail Banking Customer — Basic Tier',
  facts:        ['abc.user1 in webseal-sim realm', '3 accounts: Traditional IRA, Brokerage, 401(k)', 'Rate limit: 20 requests per 60 seconds', 'No access to Reports, Transfer, or Admin'],
  riskSignal:   'Alex attempts to access another customer\'s account (ACC002001) — OPA should block it at the gateway before the domain service is ever called.',
  goldenThread: 'Alex logs in through federated OIDC (no JWT in browser), sees his 3 accounts, gets blocked trying to access a competitor\'s account, hits rate limits, logs out — and his session is revoked instantly.',
}

// ── Acts ──────────────────────────────────────────────────────────────────────
const ACTS = [
  // ACT 1
  {
    n: 1,
    label: 'OIDC Authentication',
    subtitle: 'The First Login That Starts Everything',
    Icon: LockIcon,
    colors: C_CYAN,
    duration: '5 min',
    overview: 'Walk through the full OIDC Auth Code + PKCE flow. Show that the browser never receives a JWT — only an opaque httpOnly cookie. Demonstrate the Webseal federation where the on-premises IDP authenticates the user while the SP realm issues the modern token.',
    steps: [
      {
        id: 'a1s1',
        title: 'Open the Portal',
        uiNav: 'Navigate to: http://abc.authstack.local/portal',
        story: 'The React app boots and immediately calls GET /session-api/info to check for an existing session. No session exists — ProtectedRoute redirects to the LoginPage. The LoginPage shows four user cards with their tier and account information.',
        highlights: ['LoginPage user cards show tier badges (BASIC, PREMIUM, ADMIN)', 'Sign In button triggers oauth2-proxy — not a local login form', 'URL stays at abc.authstack.local (Caddy port 80) throughout'],
        businessPoint: 'The application has no local login form — authentication is entirely delegated to the enterprise identity system. This is the correct enterprise pattern: the app trusts the IdP, not its own password store.',
      },
      {
        id: 'a1s2',
        title: 'Initiate OIDC Flow',
        uiNav: 'Click: Sign In button (or any user card button)',
        story: 'Clicking Sign In sends the browser to /oauth2/sign_in?rd=/portal/dashboard. oauth2-proxy generates a PKCE code_verifier and code_challenge, then redirects to Keycloak abc-realm. Keycloak detects the webseal-oidc identity provider and redirects again to the webseal-sim realm login page.',
        outputSnippet: 'GET /oauth2/sign_in?rd=%2Fportal%2Fdashboard\n  --> 302 --> Keycloak /auth?client_id=abc-portal&\n      response_type=code&code_challenge=...&\n      code_challenge_method=S256',
        highlights: ['Browser URL changes to abc.authstack.local/auth (Keycloak)', 'No credentials entered yet — federation happening first', 'Keycloak shows abc-realm branding briefly, then delegates to webseal-sim'],
        businessPoint: 'PKCE (Proof Key for Code Exchange) prevents authorization code interception attacks — a critical security control for browser-based clients.',
      },
      {
        id: 'a1s3',
        title: 'Webseal Federation Login',
        uiNav: 'Enter credentials: abc.user1 / Password1!',
        story: 'The user enters credentials into the webseal-sim realm (simulating the Webseal / MyABCSSO on-premises login page). Keycloak webseal-sim authenticates the user and returns an OIDC token to abc-realm. abc-realm then issues its own RS256 JWT and the authorization code flow completes.',
        highlights: ['Login form is the webseal-sim Keycloak UI — simulates on-prem Webseal', 'Same credentials the user would use with legacy Webseal', 'User experience unchanged — modern OIDC happens transparently behind it'],
        businessPoint: 'The federation pattern means ABC can adopt modern OIDC without requiring users to re-register or change their passwords. The transition to cloud identity is invisible to end users.',
      },
      {
        id: 'a1s4',
        title: 'Inspect the Cookie — No JWT in Browser',
        uiNav: 'Open: DevTools (F12) > Application > Cookies > abc.authstack.local',
        story: 'After successful login, the browser is redirected back to /portal/dashboard. The React app loads and the AuthContext shows the user is authenticated. Open DevTools and look at the cookies — there is an _abc_session cookie but no JWT anywhere in the browser.',
        outputSnippet: '// DevTools > Application > Cookies\n_abc_session = "abc-authstack_...(opaque 64-char random)"\n  HttpOnly: true\n  Secure:   false (local)\n  SameSite: Lax\n\n// No JWT visible in:\n//   Cookies, LocalStorage, SessionStorage, Headers',
        highlights: ['_abc_session is marked HttpOnly — JavaScript cannot read it', 'The value is an opaque random string, not a JWT (no three-part base64)', 'Open any other tab: same session works (same cookie)', 'XSS attack cannot steal the JWT because the JWT is not in the browser'],
        businessPoint: 'This is the BFF pattern in action. PCI-DSS and financial-services compliance increasingly require that access tokens not be exposed to browser-side JavaScript. This architecture satisfies that requirement by design.',
      },
    ],
  },

  // ACT 2
  {
    n: 2,
    label: 'Account Authorization',
    subtitle: 'OPA Enforces Account Ownership at the Gateway',
    Icon: ShieldIcon,
    colors: C_BLUE,
    duration: '7 min',
    overview: 'Demonstrate account-level authorization enforced by OPA. Show that a user can only access their own accounts — trying to access another user\'s account returns 403, and the domain service is never reached. This is OPA rule 4 in action.',
    steps: [
      {
        id: 'a2s1',
        title: 'View Own Accounts',
        uiNav: 'Navigate to: Accounts page',
        story: 'Logged in as abc.user1 (Alex Chen), clicking Accounts calls GET /portal-api/accounts. The APIM pipeline runs: it fetches the accounts list from the Accounts API ([ACC001001, ACC001002, ACC001003]), embeds them in the AuthZ JWT, OPA rule 5 allows the list endpoint, and the Portal API returns 3 accounts.',
        outputSnippet: '// GET /portal-api/accounts\n// APIM AuthZ JWT claims:\n{\n  "sub": "abc.user1",\n  "user_tier": "basic",\n  "accounts": ["ACC001001","ACC001002","ACC001003"],\n  "exp": 1712347899\n}\n// OPA rule 5: allow -- any authenticated user can see their list\n// 200 OK: 3 accounts returned',
        highlights: ['3 account cards visible: Traditional IRA, Brokerage, 401(k)', 'Total portfolio value calculated server-side', 'Each card shows account type badge and YTD return'],
        businessPoint: 'The account list is scoped to exactly the accounts this user owns — a critical requirement for financial services data isolation.',
      },
      {
        id: 'a2s2',
        title: 'Access Own Account Detail',
        uiNav: 'Click: Traditional IRA card (ACC001001)',
        story: 'Clicking an account card calls GET /portal-api/accounts/ACC001001. APIM extracts ACC001001 from the path using OPA rule 4\'s account_from_path() helper and checks that it is in the user\'s accounts claim. It is — OPA allows.',
        outputSnippet: '// OPA input for GET /portal-api/accounts/ACC001001:\n{\n  "path": "/portal-api/accounts/ACC001001",\n  "method": "GET",\n  "user_id": "abc.user1",\n  "user_tier": "basic",\n  "accounts": ["ACC001001","ACC001002","ACC001003"]\n}\n// Rule 11: startswith(path,"/portal-api/accounts/")\n//          account_from_path = "ACC001001"\n//          "ACC001001" in input.accounts => TRUE\n// OPA: {"result": true} --> 200 OK',
        highlights: ['Account detail shows: value, cost basis, YTD return, institution', 'Transaction history button visible (will be blocked for basic tier)', 'URL contains the account ID: /accounts/ACC001001'],
        businessPoint: 'Account detail visibility is enforced at the policy layer — the domain service cannot accidentally return another customer\'s data because OPA never allows the request to reach it.',
      },
      {
        id: 'a2s3',
        title: 'Cross-Account Access Attempt (403)',
        uiNav: 'Navigate to: http://abc.authstack.local/portal/accounts/ACC002001',
        story: 'ACC002001 belongs to abc.user2 (Jordan Rivera). When Alex tries to access it directly (by typing the URL or using the API lab), OPA rule 11 checks that ACC002001 is in Alex\'s accounts claim — it is not. OPA returns false. APIM returns 403 Forbidden before the domain service is ever called.',
        outputSnippet: '// OPA input for GET /portal-api/accounts/ACC002001:\n{\n  "path": "/portal-api/accounts/ACC002001",\n  "user_id": "abc.user1",\n  "accounts": ["ACC001001","ACC001002","ACC001003"]\n}\n// Rule 11: account_from_path = "ACC002001"\n//          "ACC002001" in input.accounts => FALSE\n// No rule fires --> default allow := false\n// OPA: {"result": false}\n// APIM: 403 Forbidden {"message":"Forbidden","enforced_by":"OPA"}',
        highlights: ['Browser shows 403 error — not 404 (account existence not revealed)', 'Domain API log shows zero requests — OPA blocked at gateway', 'Same URL pattern works for own accounts but not others'],
        businessPoint: 'This is the most critical security control: account-level isolation enforced at the API gateway. Even if a user knows another customer\'s account ID, they cannot access it. The domain service never processes the request.',
        isGate: true,
        gateLabel: 'OPA Rule 11 — Account Ownership Check',
      },
      {
        id: 'a2s4',
        title: 'Verify in APIM Logs',
        uiNav: 'Check: http://localhost:8003/health (or APIM container logs)',
        story: 'The APIM enforcement pipeline logs every decision. The request for ACC002001 shows the OPA decision (false), the 403 response, and the user context. The Portal API container log shows no matching request — the gateway blocked it before it reached the domain service.',
        outputSnippet: '// Docker logs abc-apim-sim:\n"path": "/portal-api/accounts/ACC002001",\n"user_id": "abc.user1",\n"opa_decision": false,\n"action": "DENY",\n"status": 403,\n"enforced_by": "OPA"\n\n// Docker logs abc-portal-api: (no entry for ACC002001)',
        highlights: ['OPA decision logged: false', 'Portal API has ZERO log entry for this request', 'APIM enforced_by: OPA tag in the response'],
        businessPoint: 'The audit trail shows the OPA decision at the gateway layer. Compliance teams can verify that access control decisions are logged centrally, not scattered across individual microservices.',
      },
    ],
  },

  // ACT 3
  {
    n: 3,
    label: 'Tier-Based Authorization',
    subtitle: 'Same URL, Different Outcome Based on Tier',
    Icon: BarChartIcon,
    colors: C_EMERALD,
    duration: '6 min',
    overview: 'Demonstrate tier-based feature gating. A basic-tier user trying to access Reports gets a 403 from OPA. The same URL accessed by a premium-tier user returns 200. The domain service code is identical for both — the gateway makes all access decisions.',
    steps: [
      {
        id: 'a3s1',
        title: 'Basic Tier: Reports Blocked',
        uiNav: 'Navigate to: Reports page (as abc.user1)',
        story: 'Still logged in as abc.user1 (basic tier), clicking Reports triggers a call to GET /portal-api/reports/summary. OPA rule 14 requires user_tier in {"premium","admin"}. Alex\'s tier is "basic" — no rule fires. OPA returns false and APIM returns 403.',
        outputSnippet: '// OPA input:\n{"path":"/portal-api/reports/summary","method":"GET","user_tier":"basic"}\n// Rule 14: input.user_tier in {"premium","admin"} => FALSE (basic)\n// Default: {"result": false}\n// APIM: 403 Forbidden',
        highlights: ['Reports page shows 403 error alert from API', 'Nav item shows Reports (accessible to write the URL) but API is blocked', 'Layout.jsx hides Transfer from basic tier (nav-level gate — not security)'],
        businessPoint: 'Premium-tier features are enforced at the API gateway — users cannot access data by making direct API calls or exploiting frontend state. The gate is at the backend, not the UI.',
        isGate: true,
        gateLabel: 'OPA Rule 14 — Tier Gate (basic blocked)',
      },
      {
        id: 'a3s2',
        title: 'Switch to Premium User',
        uiNav: 'Sign out > Sign in as: abc.user2 / Password2!',
        story: 'Sign out from abc.user1 and log in as abc.user2 (Jordan Rivera, premium tier). The session for abc.user1 is deleted from Valkey on sign-out. Log in as abc.user2 — the OIDC flow runs again, a new session is created, and the new AuthZ JWT contains user_tier: "premium".',
        highlights: ['Sign out URL: /oauth2/sign_out?rd=/portal/dashboard', 'New _abc_session cookie set for abc.user2 session', 'Dashboard shows Jordan Rivera (user2) with 2 accounts'],
        businessPoint: 'Session transition is immediate — the old session is invalidated the moment sign-out completes. There is no window where both sessions are valid simultaneously.',
      },
      {
        id: 'a3s3',
        title: 'Premium Tier: Reports Allowed',
        uiNav: 'Navigate to: Reports page (as abc.user2)',
        story: 'As abc.user2 (premium tier), the same /portal-api/reports/summary call is made. OPA rule 14 now evaluates user_tier in {"premium","admin"} — premium is in the set, so allow := true. Full portfolio analytics load.',
        outputSnippet: '// OPA input:\n{"path":"/portal-api/reports/summary","method":"GET","user_tier":"premium"}\n// Rule 14: "premium" in {"premium","admin"} => TRUE\n// OPA: {"result": true}\n// Portal API: 200 OK\n{\n  "total_value": 99500.00,\n  "total_cost": 84000.00,\n  "total_gain": 15500.00,\n  "total_gain_pct": 18.45,\n  "ytd_return_pct": 9.25\n}',
        highlights: ['Reports page loads: KPI cards, portfolio summary, performance chart', 'Same URL, different user_tier claim = different outcome', 'Recharts LineChart shows 12 months of portfolio performance'],
        businessPoint: 'Premium monetization is enforced at the API layer — bypassing the UI cannot grant access to premium features. This is required for any subscription-based financial product.',
      },
      {
        id: 'a3s4',
        title: 'Fund Transfer (Premium Feature)',
        uiNav: 'Navigate to: Transfer page (as abc.user2)',
        story: 'The Transfer page lets premium users initiate fund transfers between accounts. OPA rule 13 requires: POST method, /portal-api/accounts/*/transfer path, tier in {premium,admin}, and ownership of the source account. All four conditions are satisfied for abc.user2.',
        outputSnippet: '// OPA rule 13 evaluation:\n// method == "POST": TRUE\n// path matches /portal-api/accounts/*/transfer: TRUE\n// user_tier in {"premium","admin"}: TRUE (premium)\n// account_from_path in input.accounts: TRUE (ACC002001 owned by user2)\n// All 4 conditions met --> allow := true\n// Portal API: {"transfer_id":"TRF1712345678","status":"PENDING"}',
        highlights: ['Transfer form shows user2\'s accounts as source options', 'Submit triggers POST with amount and destination account', 'Transfer ID TRF... returned — status: PENDING'],
        businessPoint: 'Write operations require the same four-condition OPA check as read operations — account ownership is always verified, preventing cross-customer fund movement attempts.',
      },
    ],
  },

  // ACT 4
  {
    n: 4,
    label: 'Admin Tier Access',
    subtitle: 'Admin Sees Everything — OPA Enforces the Boundary',
    Icon: AdminPanelSettingsIcon,
    colors: C_YELLOW,
    duration: '5 min',
    overview: 'Demonstrate admin-tier access controls. The admin user can access the Admin panel (user list + audit log) and view accounts across all customers. Show that the same paths are blocked for non-admin users and that the Audit page shows every security event.',
    steps: [
      {
        id: 'a4s1',
        title: 'Login as Admin',
        uiNav: 'Sign out > Sign in as: abc.admin / AdminPass!',
        story: 'Log in as abc.admin. The APIM pipeline builds an AuthZ JWT with user_tier: "admin" and accounts: [ACC001001, ACC001002, ACC002001, ACC003001]. Admin has cross-customer account visibility — intentional for the admin role.',
        outputSnippet: '// AuthZ JWT for abc.admin:\n{\n  "sub": "abc.admin",\n  "user_tier": "admin",\n  "accounts": ["ACC001001","ACC001002","ACC002001","ACC003001"],\n  "exp": ...+900\n}',
        highlights: ['Dashboard shows Admin User with ADMIN chip', 'Nav shows Admin menu item (hidden for basic/premium)', 'Layout tier filter: NAV.filter(n => n.tiers.includes(tier))'],
        businessPoint: 'Admin access is granted by the identity system (Keycloak user_tier claim), not by application code. The same OPA rules that protect basic users protect admin boundaries — a compromised admin session has exactly admin-tier access, no more.',
      },
      {
        id: 'a4s2',
        title: 'Access Admin Panel',
        uiNav: 'Navigate to: Admin page',
        story: 'The Admin page calls GET /portal-api/admin/users and GET /portal-api/admin/audit simultaneously. OPA rule 15 allows both because user_tier == "admin". The panel shows all 4 users with their tiers, account counts, and last login. The Audit tab shows 12 security events.',
        outputSnippet: '// OPA rule 15:\n// input.user_tier == "admin"\n// startswith(input.path, "/portal-api/admin")\n// --> allow := true\n\n// Admin users response:\n{"total": 4, "users": [\n  {"user_id":"abc.user1","tier":"basic","account_count":3},\n  {"user_id":"abc.user2","tier":"premium","account_count":2},\n  {"user_id":"abc.user3","tier":"premium","account_count":3},\n  {"user_id":"abc.admin","tier":"admin","account_count":4}\n]}',
        highlights: ['Users tab: all 4 users with tier chips', 'Denied Events counter: shows access denials (EVT008: DENIED)', 'Audit Log tab: 12 events with timestamps, actions, and results'],
        businessPoint: 'The audit log is the compliance foundation — every access event, including denied attempts, is recorded. This satisfies SOC 2 Type II, PCI-DSS, and financial-services regulatory audit requirements.',
      },
      {
        id: 'a4s3',
        title: 'Non-Admin Blocked from Admin Paths',
        uiNav: 'Sign in as abc.user1 > Navigate to http://abc.authstack.local/portal/admin',
        story: 'Switch to abc.user1 and navigate directly to the admin URL. The portal page component renders but the API calls to /portal-api/admin/* return 403. OPA rule 15 requires user_tier == "admin" — user1\'s tier is "basic".',
        outputSnippet: '// OPA input:\n{"path":"/portal-api/admin/users","user_tier":"basic"}\n// Rule 15: "basic" == "admin" => FALSE\n// Default: {"result": false}\n// APIM: 403 Forbidden',
        highlights: ['Admin page renders (React routing has no auth — security is at API)', 'API calls return 403 — page shows error alerts', 'This demonstrates defence-in-depth: UI hides the link but API enforces the rule'],
        businessPoint: 'The frontend hides the Admin link from non-admin users as a UX convenience only — the actual security enforcement is at the API gateway. Attackers who bypass the UI still get blocked by OPA.',
        isGate: true,
        gateLabel: 'OPA Rule 15 — Admin Tier Boundary',
      },
      {
        id: 'a4s4',
        title: 'Audit Log Deep Dive',
        uiNav: 'Admin > Audit Log tab (as abc.admin)',
        story: 'Log back in as abc.admin and review the audit log. Notice EVT008: abc.user1 attempted TRANSFER_ATTEMPT on ACC002001 (user2\'s account) and got DENIED. This event was logged by the APIM enforcement pipeline when OPA rejected the request.',
        outputSnippet: '// EVT008 in audit log:\n{\n  "event_id": "EVT008",\n  "timestamp": "2026-04-03T08:15:00Z",\n  "user_id": "abc.user1",\n  "action": "TRANSFER_ATTEMPT",\n  "resource": "ACC002001",\n  "result": "DENIED",\n  "ip": "10.0.0.44"\n}',
        highlights: ['Red DENIED chip on EVT008 row', 'Attempted cross-account transfer captured with IP address', '12 audit events total — mix of SUCCESS and DENIED'],
        businessPoint: 'Every security event — including failed attempts — is logged. Fraud teams can correlate denied events to detect account enumeration attacks or insider threat patterns.',
      },
    ],
  },

  // ACT 5
  {
    n: 5,
    label: 'Rate Limiting',
    subtitle: 'Redis Sliding Window Enforces Per-Tier Limits',
    Icon: SpeedIcon,
    colors: C_ORANGE,
    duration: '4 min',
    overview: 'Demonstrate the Redis sliding-window rate limiter. basic-tier users hit a 429 after 20 requests in 60 seconds. premium users get 100. admin users are unlimited. The Locust load test can trigger rate limiting automatically.',
    steps: [
      {
        id: 'a5s1',
        title: 'Basic Tier Rate Limit (20/min)',
        uiNav: 'Login as abc.user1 > navigate rapidly through: Dashboard, Accounts, Account Detail (x3)',
        story: 'abc.user1 is rate limited to 20 requests per 60-second sliding window. After ~20 rapid navigations, the next request returns 429 Too Many Requests. The APIM pipeline runs the Redis pipeline: ZREMRANGEBYSCORE → ZCARD (count=20 >= limit=20) → return False.',
        outputSnippet: '// Redis sliding window (after 20 requests):\nZREMRANGEBYSCORE ratelimit:abc.user1 0 (now-60)\nZCARD ratelimit:abc.user1  --> 20\n20 >= limit(basic=20) --> DENY\n\n// APIM returns:\n{\n  "statusCode": 429,\n  "message": "Rate limit exceeded",\n  "limit": 20,\n  "window": "60s",\n  "enforced_by": "APIM"\n}',
        highlights: ['Browser shows 429 error after rapid page navigation', 'Retry-After header indicates when the window resets', 'Wait 60 seconds — requests succeed again'],
        businessPoint: 'Rate limiting prevents API abuse and protects backend services. For financial APIs, rate limits also prevent account enumeration attacks and reduce the blast radius of credential-stuffing.',
        isGate: true,
        gateLabel: 'Redis Rate Limit — basic tier 20/min',
      },
      {
        id: 'a5s2',
        title: 'Premium vs Basic Limit Comparison',
        uiNav: 'Run Locust test: see task > Run Locust Test in .vscode',
        story: 'The Locust load test (locustfile.py) drives 10 virtual users at 2 users/second for 1 minute. basic-tier users (20/min limit) will hit 429s much sooner than premium users (100/min). admin users run through the full test without any 429s.',
        outputSnippet: '// locustfile.py task targets:\n// GET /portal-api/dashboard\n// GET /portal-api/accounts\n// GET /api/health\n\n// Expected results at 10 VUs, 2/s ramp:\n// abc.user1 (basic):   429s after ~20 req/min\n// abc.user2 (premium): 429s after ~100 req/min\n// abc.admin:           No 429s (unlimited)',
        highlights: ['Locust web UI at http://localhost:8089 (if started)', 'Failure % rises quickly for basic-tier users', 'Admin user shows 0% failure rate throughout test'],
        businessPoint: 'Tiered rate limits align with business model: premium customers get higher throughput. This is enforced at the gateway without any code changes in domain services — add a new tier by editing RATE_LIMITS in apim-sim/src/main.py.',
      },
      {
        id: 'a5s3',
        title: 'Admin Unlimited Rate',
        uiNav: 'Login as abc.admin > rapidly call GET /portal-api/admin/users 30+ times',
        story: 'abc.admin has user_tier: "admin", which maps to RATE_LIMITS["admin"] = None. The check_rate_limit function returns (True, 9999) immediately without touching Redis. Admin users never get rate limited regardless of request volume.',
        outputSnippet: '// check_rate_limit("abc.admin", "admin"):\nlimit = RATE_LIMITS.get("admin")  # --> None\nif limit is None:\n    return True, 9999  # skip Redis entirely\n\n// 30 rapid requests -- all 200 OK, no Redis keys created',
        highlights: ['Admin panel accessible without any 429 errors', 'No Redis sorted-set key created for admin users', 'Useful for audit log bulk queries and admin operations'],
        businessPoint: 'Admin operations (user management, compliance audits) should never be rate-limited. The unlimited tier ensures compliance activities are never blocked by the same controls that protect against abuse.',
      },
    ],
  },

  // ACT 6
  {
    n: 6,
    label: 'Session Revocation',
    subtitle: 'Instant Logout — JWT Expiry is Irrelevant',
    Icon: PowerOffIcon,
    colors: C_VIOLET,
    duration: '4 min',
    overview: 'Demonstrate instant session revocation — the key advantage of the BFF pattern over pure JWT approaches. Signing out from one tab immediately invalidates the session in all other tabs, even if the Keycloak JWT has not yet expired.',
    steps: [
      {
        id: 'a6s1',
        title: 'Open Two Browser Tabs',
        uiNav: 'Login as abc.user2 > open a second tab at http://abc.authstack.local/portal/dashboard',
        story: 'Log in as abc.user2 in one browser tab. Open a second tab at /portal/dashboard. Both tabs share the same _abc_session cookie and are fully authenticated. This would also work from an Incognito window — any request with the same cookie gets the same session.',
        highlights: ['Both tabs show Jordan Rivera (user2) authenticated', 'Same _abc_session cookie value in both tabs (shown in DevTools)', 'Session is server-side — the cookie is just a key'],
        businessPoint: 'A single compromised session cookie gives access from any device or location. This is why instant revocation matters — once a suspicious session is detected, security teams must be able to terminate it immediately.',
      },
      {
        id: 'a6s2',
        title: 'Sign Out in Tab 1',
        uiNav: 'Tab 1: Click the Sign Out (logout) button in the top-right',
        story: 'Clicking Sign Out navigates to /oauth2/sign_out. oauth2-proxy deletes the session key from Valkey and issues a Keycloak session invalidation. The Valkey key is deleted immediately — the _abc_session cookie is now orphaned (the value exists in the browser but the server-side data is gone).',
        outputSnippet: '// oauth2-proxy sign-out action:\n1. GET /oauth2/sign_out?rd=/portal/dashboard\n2. oauth2-proxy: Redis DEL {session_key}  --> 1 (deleted)\n3. Forward revocation to Keycloak: GET /auth/realms/abc-realm/protocol/openid-connect/logout\n4. Keycloak session invalidated\n5. Browser: _abc_session cookie cleared\n6. Redirect: /portal/dashboard --> LoginPage',
        highlights: ['Tab 1 redirected to LoginPage immediately', 'Valkey key deleted — session data gone', 'Keycloak session also invalidated (no silent re-auth)'],
        businessPoint: 'In a pure JWT system, signing out can only clear the browser-side token — the JWT itself remains valid until expiry (typically 15-60 minutes). This is a significant security gap for fraud response.',
      },
      {
        id: 'a6s3',
        title: 'Tab 2 is Now Unauthenticated',
        uiNav: 'Tab 2: Refresh the page / navigate to another section',
        story: 'Immediately refresh Tab 2. The React app calls /session-api/info — oauth2-proxy receives the _abc_session cookie, looks up the key in Valkey, and finds nothing (it was deleted). oauth2-proxy returns 401. The React client.js redirects Tab 2 to the login page.',
        outputSnippet: '// Tab 2 refresh:\nfetch("/session-api/info", {credentials:"include"})\n  --> Cookie: _abc_session=abc-authstack_...(same cookie)\n  --> oauth2-proxy: Redis GET session_key --> nil (deleted)\n  --> oauth2-proxy: 401 Unauthorized\n  --> client.js: window.location.href = "/oauth2/sign_in?rd=..."\n  --> Tab 2: redirected to login',
        highlights: ['Tab 2 redirected to login page immediately on refresh', 'Revocation latency: <100ms (Redis DEL is O(1))', 'No waiting for JWT expiry — revocation is immediate'],
        businessPoint: 'Instant revocation is the key compliance differentiator. Financial services regulations (FFIEC, PCI-DSS) require the ability to immediately terminate compromised sessions. BFF enables this; pure JWT does not.',
        isGate: true,
        gateLabel: 'Session Revocation — Valkey DEL in <100ms',
      },
    ],
  },

  // ACT 7
  {
    n: 7,
    label: 'Cross-Account Isolation',
    subtitle: 'Seven Scenarios — Zero Cross-Customer Data Leaks',
    Icon: BlockIcon,
    colors: C_RED,
    duration: '5 min',
    overview: 'Walk through the cross-account access isolation scenarios that form the core ABC security requirement. Users can only access their own accounts. This is enforced by OPA rule 4 / rule 11 on every single request — no exceptions, no bypass paths.',
    steps: [
      {
        id: 'a7s1',
        title: 'User2 Cannot Access User1 Accounts',
        uiNav: 'Login as abc.user2 > attempt GET /portal/accounts/ACC001001',
        story: 'abc.user2 (Jordan Rivera) owns ACC002001 and ACC002002. Attempting to access ACC001001 (owned by abc.user1) directly via the URL is blocked by OPA rule 11. The account_from_path helper extracts ACC001001 and checks it against user2\'s claims — it is not there.',
        outputSnippet: '// OPA rule 11 for user2 accessing ACC001001:\n// account_from_path("/portal-api/accounts/ACC001001") = "ACC001001"\n// "ACC001001" in ["ACC002001","ACC002002"] => FALSE\n// allow := false\n// APIM: 403 Forbidden',
        highlights: ['URL /portal/accounts/ACC001001 shows 403', 'API call also returns 403 (UI bypass does not help)', 'Domain API container: zero log entry'],
        businessPoint: 'Account isolation is the most critical ABC security requirement. A customer with knowledge of another account number cannot access it in any way — the OPA check is on every path, every method, every request.',
      },
      {
        id: 'a7s2',
        title: 'User3 Cannot Access User2 Accounts',
        uiNav: 'Login as abc.user3 > attempt GET /portal/accounts/ACC002002',
        story: 'abc.user3 (Morgan Patel) owns ACC003001, ACC003002, ACC003003. ACC002002 belongs to abc.user2. OPA evaluates rule 11: account_from_path("/portal-api/accounts/ACC002002") = "ACC002002" which is not in user3\'s claims ["ACC003001","ACC003002","ACC003003"]. 403.',
        outputSnippet: '// OPA: "ACC002002" in ["ACC003001","ACC003002","ACC003003"] => FALSE\n// 403 Forbidden',
        highlights: ['Different user, same block mechanism', 'Works consistently across all user/account combinations', 'Admin is the only user who can cross account boundaries'],
        businessPoint: 'The policy is stateless and consistent — the same 3-line Rego rule enforces isolation for all user/account combinations without any explicit deny lists or complex logic.',
      },
      {
        id: 'a7s3',
        title: 'Admin Cross-Account Visibility',
        uiNav: 'Login as abc.admin > view ACC001001, then ACC002001, then ACC003001',
        story: 'abc.admin\'s AuthZ JWT includes accounts ["ACC001001","ACC001002","ACC002001","ACC003001"]. These are cross-customer accounts — admin legitimately needs audit visibility across customers. OPA rule 11 allows each access because each account IS in admin\'s claims.',
        outputSnippet: '// Admin AuthZ JWT accounts:\n["ACC001001","ACC001002","ACC002001","ACC003001"]\n\n// OPA rule 11 for admin accessing ACC002001:\n// "ACC002001" in ["ACC001001","ACC001002","ACC002001","ACC003001"] => TRUE\n// allow := true --> 200 OK',
        highlights: ['Admin can view accounts from user1, user2, and user3', 'Admin cannot view ACC001003 (not in admin\'s claims in demo)', 'Scope of admin visibility is controlled via Accounts API data'],
        businessPoint: 'Admin cross-visibility is an explicit business decision encoded in the Accounts API data (MOCK_ACCOUNTS["abc.admin"]). In production, the real Accounts service controls admin scope — the authorization policy does not need to change.',
      },
      {
        id: 'a7s4',
        title: 'Summary: Zero Bypass Paths',
        uiNav: 'Review: the APIM enforcement architecture diagram',
        story: 'Every possible bypass path has been closed. Direct API calls without a cookie return 401 from oauth2-proxy. Calls with a valid cookie but wrong account return 403 from OPA. Calls that exceed rate limits return 429. Admin endpoints return 403 for non-admin. The domain services themselves have no bypass code — network isolation ensures only APIM can reach them.',
        highlights: ['No JWT in browser — XSS cannot steal tokens', 'No bypass via direct domain service calls — network isolation', 'No bypass via tier escalation — tier from Keycloak JWT only', 'No access by account ID guessing — OPA ownership check'],
        businessPoint: 'Defence in depth: 8 layers of enforcement (Caddy TLS, oauth2-proxy session, APIM JWT decode, Accounts API claims, AuthZ JWT, OPA policy, Redis rate limit, header injection + trust). An attacker must defeat all 8 layers simultane to gain unauthorized access.',
      },
    ],
  },
]

// ── Stat boxes ─────────────────────────────────────────────────────────────────
const STATS = [
  { label: 'Acts', value: ACTS.length },
  { label: 'Scenarios', value: ACTS.reduce((s, a) => s + a.steps.length, 0) },
  { label: 'Services', value: 10 },
  { label: 'OPA Rules', value: 15 },
]

// ── Old World vs AI World table ───────────────────────────────────────────────
const COMPARISON = [
  { old: 'JWT sent to browser — XSS can steal it', now: 'JWT stored in Valkey — browser holds opaque cookie only' },
  { old: 'Session revocation requires waiting for JWT expiry (15–60 min gap)', now: 'Session revocation in <100ms — delete the Valkey key' },
  { old: 'Authorization logic in every microservice — drift inevitable', now: 'All authorization in one 90-line OPA Rego file — centrally governed' },
  { old: 'Account isolation coded in each service — inconsistent', now: 'OPA rule 11: 3-line Rego rule enforces isolation on every request' },
  { old: 'Rate limits applied inconsistently per service', now: 'Redis sliding-window rate limit at the APIM gateway — all services covered' },
  { old: 'Domain services contain auth, authz, rate-limit code', now: 'Domain services: zero auth code — APIM injects trusted headers' },
]

// ── DemoPage component ────────────────────────────────────────────────────────
export default function DemoPage() {
  const [activeAct,  setActiveAct]   = useState(0)
  const [activeStep, setActiveStep]  = useState(0)
  const [execMode,   setExecMode]    = useState(false)

  const act  = ACTS[activeAct]
  const step = act.steps[activeStep]
  const c    = act.colors

  const handleActChange = (_, v) => { setActiveAct(v); setActiveStep(0) }
  const prevStep = () => setActiveStep(s => Math.max(0, s - 1))
  const nextStep = () => setActiveStep(s => Math.min(act.steps.length - 1, s + 1))

  return (
    <Box sx={{ p: 3, bgcolor: '#080f1a', minHeight: '100%' }}>
      {/* ── Page Header ─────────────────────────────────────────── */}
      <Box display="flex" alignItems="flex-start" justifyContent="space-between" mb={3} flexWrap="wrap" gap={2}>
        <Box>
          <Typography variant="h4" fontWeight={700} sx={{ color: '#f1f5f9' }}>Demo Playbook</Typography>
          <Typography variant="body2" sx={{ color: '#64748b', mt: 0.5 }}>
            7 security scenarios demonstrating the ABC AuthStack architecture. For each scenario, follow the UI navigation prompts.
          </Typography>
        </Box>
        <Box display="flex" alignItems="center" gap={1}>
          <Typography variant="caption" sx={{ color: '#64748b' }}>Executive Mode</Typography>
          <Switch checked={execMode} onChange={e => setExecMode(e.target.checked)} size="small" color="warning" />
          <Tooltip title="Executive Mode hides technical output and agent details — shows business narrative only">
            <Typography variant="caption" sx={{ color: execMode ? '#fbbf24' : '#475569', fontWeight: execMode ? 700 : 400, cursor: 'help' }}>
              {execMode ? 'ON' : 'OFF'}
            </Typography>
          </Tooltip>
        </Box>
      </Box>

      {/* ── Persona Card ─────────────────────────────────────────── */}
      <Card sx={{ bgcolor: '#0b1422', border: '1px solid #1e3a5f', mb: 3 }}>
        <CardContent sx={{ p: 2 }}>
          <Box display="flex" alignItems="flex-start" gap={2} flexWrap="wrap">
            <Box sx={{ p: 1, bgcolor: '#1e293b', borderRadius: 1 }}>
              <PersonIcon sx={{ color: '#60a5fa', fontSize: 28 }} />
            </Box>
            <Box flex={1}>
              <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
                <Typography variant="subtitle1" fontWeight={700} sx={{ color: '#f1f5f9' }}>{PERSONA.name}</Typography>
                <Chip label={PERSONA.role} size="small" sx={{ bgcolor: '#1e293b', color: '#94a3b8', fontSize: 10 }} />
              </Box>
              <Box display="flex" gap={1} flexWrap="wrap" mt={0.5}>
                {PERSONA.facts.map((f, i) => (
                  <Typography key={i} variant="caption" sx={{ color: '#64748b', fontSize: 10, fontFamily: 'monospace' }}>{f}</Typography>
                ))}
              </Box>
              <Box sx={{ bgcolor: '#1a0d00', border: '1px solid #fb923c44', borderRadius: 1, p: 1, mt: 1 }}>
                <Typography variant="caption" sx={{ color: '#fb923c', fontWeight: 700 }}>Critical Scenario: </Typography>
                <Typography variant="caption" sx={{ color: '#94a3b8' }}>{PERSONA.riskSignal}</Typography>
              </Box>
            </Box>
          </Box>
        </CardContent>
      </Card>

      {/* ── Stats ─────────────────────────────────────────────────── */}
      <Grid container spacing={2} mb={3}>
        {STATS.map(s => (
          <Grid item xs={6} sm={3} key={s.label}>
            <Card sx={{ bgcolor: '#0d1b2e', border: '1px solid #1e3a5f', textAlign: 'center', p: 2 }}>
              <Typography variant="h4" fontWeight={700} sx={{ color: '#60a5fa' }}>{s.value}</Typography>
              <Typography variant="caption" sx={{ color: '#64748b', textTransform: 'uppercase', letterSpacing: 1 }}>{s.label}</Typography>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* ── Old World vs ABC AuthStack ─────────────────────────────── */}
      <Card sx={{ bgcolor: '#0b1422', border: '1px solid #1e293b', mb: 3 }}>
        <CardContent sx={{ p: 2 }}>
          <Typography variant="subtitle2" fontWeight={700} sx={{ color: '#60a5fa', mb: 1.5, textTransform: 'uppercase', letterSpacing: 1, fontSize: 11 }}>
            Old World vs ABC AuthStack
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0 }}>
            <Box sx={{ bgcolor: '#1a0505', border: '1px solid #f8717155', borderRadius: '4px 0 0 4px', p: 1 }}>
              <Typography variant="caption" fontWeight={700} sx={{ color: '#f87171', display: 'block', mb: 0.5, textTransform: 'uppercase', fontSize: 10 }}>Old World</Typography>
              {COMPARISON.map((r, i) => (
                <Box key={i} display="flex" gap={0.7} alignItems="flex-start" mb={0.5}>
                  <Box sx={{ width: 4, height: 4, borderRadius: '50%', bgcolor: '#f87171', mt: 0.8, flexShrink: 0 }} />
                  <Typography variant="caption" sx={{ color: '#fca5a5', lineHeight: 1.5 }}>{r.old}</Typography>
                </Box>
              ))}
            </Box>
            <Box sx={{ bgcolor: '#031812', border: '1px solid #34d39955', borderRadius: '0 4px 4px 0', p: 1 }}>
              <Typography variant="caption" fontWeight={700} sx={{ color: '#34d399', display: 'block', mb: 0.5, textTransform: 'uppercase', fontSize: 10 }}>ABC AuthStack</Typography>
              {COMPARISON.map((r, i) => (
                <Box key={i} display="flex" gap={0.7} alignItems="flex-start" mb={0.5}>
                  <Box sx={{ width: 4, height: 4, borderRadius: '50%', bgcolor: '#34d399', mt: 0.8, flexShrink: 0 }} />
                  <Typography variant="caption" sx={{ color: '#6ee7b7', lineHeight: 1.5 }}>{r.now}</Typography>
                </Box>
              ))}
            </Box>
          </Box>
        </CardContent>
      </Card>

      {/* ── Act Tabs ──────────────────────────────────────────────── */}
      <Box sx={{ overflowX: 'auto', mb: 2 }}>
        <Tabs
          value={activeAct}
          onChange={handleActChange}
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            bgcolor: '#0b1422', border: '1px solid #1e293b', borderRadius: 1,
            '& .MuiTab-root': { color: '#64748b', textTransform: 'none', fontWeight: 600, minWidth: 140 },
            '& .Mui-selected': { color: ACTS[activeAct].colors.text },
            '& .MuiTabs-indicator': { bgcolor: ACTS[activeAct].colors.dot },
          }}
        >
          {ACTS.map(a => (
            <Tab
              key={a.n}
              icon={<a.Icon sx={{ fontSize: 16 }} />}
              iconPosition="start"
              label={
                <Box>
                  <Typography variant="caption" sx={{ display: 'block', fontWeight: 700 }}>{a.label}</Typography>
                  <Typography variant="caption" sx={{ fontSize: 9, opacity: 0.6 }}>{a.duration}</Typography>
                </Box>
              }
            />
          ))}
        </Tabs>
      </Box>

      {/* ── Act Overview ─────────────────────────────────────────── */}
      <Box sx={{ bgcolor: c.bg, border: `1px solid ${c.border}`, borderRadius: 1, p: 2, mb: 2 }}>
        <Box display="flex" alignItems="center" gap={1.5} mb={1}>
          <act.Icon sx={{ color: c.text, fontSize: 20 }} />
          <Box>
            <Typography variant="subtitle1" fontWeight={700} sx={{ color: c.text }}>Act {act.n}: {act.label}</Typography>
            <Typography variant="caption" sx={{ color: c.dot, opacity: 0.8, fontStyle: 'italic' }}>{act.subtitle}</Typography>
          </Box>
          <Chip label={act.duration} size="small" sx={{ ml: 'auto', bgcolor: c.badge, color: c.text, fontWeight: 700, fontSize: 10 }} />
        </Box>
        <Typography variant="body2" sx={{ color: '#94a3b8', lineHeight: 1.7 }}>{act.overview}</Typography>
      </Box>

      {/* ── Step List + Detail ────────────────────────────────────── */}
      <Grid container spacing={2}>
        {/* Step list sidebar */}
        <Grid item xs={12} sm={4} md={3}>
          <Card sx={{ bgcolor: '#0b1422', border: '1px solid #1e293b' }}>
            <CardContent sx={{ p: 1.5 }}>
              {act.steps.map((s, i) => (
                <Box
                  key={s.id}
                  onClick={() => setActiveStep(i)}
                  sx={{
                    p: 1.5, borderRadius: 1, cursor: 'pointer', mb: 0.5,
                    bgcolor: i === activeStep ? c.highlight : 'transparent',
                    border: `1px solid ${i === activeStep ? c.border : 'transparent'}`,
                    '&:hover': { bgcolor: c.highlight },
                  }}
                >
                  <Box display="flex" alignItems="center" gap={1}>
                    <Box sx={{
                      width: 22, height: 22, borderRadius: '50%', flexShrink: 0,
                      bgcolor: i === activeStep ? c.dot : '#1e293b',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <Typography variant="caption" sx={{ color: i === activeStep ? '#0b1120' : '#64748b', fontWeight: 700, fontSize: 10 }}>
                        {i + 1}
                      </Typography>
                    </Box>
                    <Typography variant="caption" sx={{ color: i === activeStep ? c.text : '#94a3b8', fontWeight: i === activeStep ? 700 : 400, lineHeight: 1.3 }}>
                      {s.title}
                    </Typography>
                    {s.isGate && <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: '#fb923c', ml: 'auto', flexShrink: 0 }} />}
                  </Box>
                </Box>
              ))}
            </CardContent>
          </Card>
        </Grid>

        {/* Step detail */}
        <Grid item xs={12} sm={8} md={9}>
          <Card sx={{ bgcolor: '#0b1422', border: `1px solid ${c.border}` }}>
            <CardContent sx={{ p: 2.5 }}>
              {/* Step header */}
              <Box display="flex" alignItems="center" gap={1} mb={1.5}>
                <Chip label={`Step ${activeStep + 1}`} size="small" sx={{ bgcolor: c.badge, color: c.text, fontWeight: 700, fontSize: 10 }} />
                <Typography variant="h6" fontWeight={700} sx={{ color: c.text }}>{step.title}</Typography>
                {step.isGate && (
                  <Chip label={step.gateLabel} size="small" sx={{ ml: 'auto', bgcolor: '#1a0d00', color: '#fb923c', border: '1px solid #fb923c55', fontSize: 10 }} />
                )}
              </Box>

              {/* UI Navigation */}
              {step.uiNav && (
                <Box sx={{ bgcolor: '#13263e', border: '1px solid #1e4a7a', borderRadius: 1, p: 1, mb: 2 }}>
                  <Typography variant="caption" fontWeight={700} sx={{ color: '#60a5fa', display: 'block', mb: 0.2, fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    UI Navigation
                  </Typography>
                  <Typography variant="body2" sx={{ color: '#93c5fd', fontFamily: 'monospace', fontSize: 12 }}>{step.uiNav}</Typography>
                </Box>
              )}

              {/* Story */}
              <Typography variant="body2" sx={{ color: '#94a3b8', lineHeight: 1.8, mb: 2 }}>
                {step.story}
              </Typography>

              {/* API Output (hidden in exec mode) */}
              {!execMode && step.outputSnippet && (
                <>
                  <Typography variant="caption" sx={{ color: c.dot, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', mb: 1, fontSize: 10 }}>
                    API / OPA Output
                  </Typography>
                  <Box sx={{ bgcolor: '#040d14', border: `1px solid ${c.border}`, borderRadius: 1, p: 1.5, mb: 2, overflowX: 'auto' }}>
                    <Typography component="pre" sx={{ color: c.outputText, fontFamily: 'monospace', fontSize: 11, lineHeight: 1.6, m: 0, whiteSpace: 'pre-wrap' }}>
                      {step.outputSnippet}
                    </Typography>
                  </Box>
                </>
              )}

              {/* Business Point */}
              {step.businessPoint && (
                <Box sx={{ bgcolor: '#06102a', border: '1px solid #1e3a5f', borderRadius: 1, p: 1.5, mb: 2 }}>
                  <Typography variant="caption" fontWeight={700} sx={{ color: '#60a5fa', display: 'block', mb: 0.3, fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    Business Value
                  </Typography>
                  <Typography variant="body2" sx={{ color: '#93c5fd', lineHeight: 1.7 }}>{step.businessPoint}</Typography>
                </Box>
              )}

              {/* Highlights */}
              {step.highlights && (
                <>
                  <Typography variant="caption" sx={{ color: c.dot, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', mb: 1, fontSize: 10 }}>
                    What to Point Out
                  </Typography>
                  <Stack spacing={0.5} mb={2}>
                    {step.highlights.map((h, i) => (
                      <Box key={i} display="flex" gap={1} alignItems="flex-start">
                        <Box sx={{ width: 4, height: 4, borderRadius: '50%', bgcolor: c.dot, mt: 0.9, flexShrink: 0 }} />
                        <Typography variant="caption" sx={{ color: '#94a3b8', lineHeight: 1.7 }}>{h}</Typography>
                      </Box>
                    ))}
                  </Stack>
                </>
              )}

              <Divider sx={{ borderColor: '#1e293b', mb: 2 }} />

              {/* Nav buttons */}
              <Box display="flex" justifyContent="space-between" alignItems="center">
                <IconButton onClick={prevStep} disabled={activeStep === 0} size="small" sx={{ color: '#60a5fa', '&:disabled': { color: '#334155' } }}>
                  <ArrowBackIcon fontSize="small" />
                </IconButton>
                <Typography variant="caption" sx={{ color: '#475569' }}>
                  {activeStep + 1} / {act.steps.length}
                </Typography>
                <IconButton onClick={nextStep} disabled={activeStep === act.steps.length - 1} size="small" sx={{ color: '#60a5fa', '&:disabled': { color: '#334155' } }}>
                  <ArrowForwardIcon fontSize="small" />
                </IconButton>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  )
}
