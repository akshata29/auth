/**
 * WorkflowPage.jsx
 * Interactive SVG canvas showing the two key ABC AuthStack workflows:
 *   1. OIDC Authentication Flow (browser login through federation)
 *   2. API Enforcement Pipeline (every authenticated API call)
 *
 * Click any node to open the slide-in detail panel.
 */

import { useState } from 'react'
import {
  Box, Card, Chip, Divider, Drawer, IconButton,
  Stack, Tab, Tabs, Typography,
} from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'

// ── Node type colours ──────────────────────────────────────────────────────────
const NODE_STYLE = {
  start:   { bg: '#0b2233', border: '#22d3ee', text: '#cffafe', sub: '#67e8f989', dot: '#22d3ee', stroke: '#22d3ee' },
  service: { bg: '#0b1a2e', border: '#60a5fa', text: '#bfdbfe', sub: '#93c5fd88', dot: '#60a5fa', stroke: '#60a5fa' },
  agent:   { bg: '#13092e', border: '#a78bfa', text: '#ede9fe', sub: '#c4b5fd88', dot: '#a78bfa', stroke: '#a78bfa' },
  gate:    { bg: '#1a0d00', border: '#fb923c', text: '#fed7aa', sub: '#fdba7488', dot: '#fb923c', stroke: '#fb923c' },
  store:   { bg: '#070f24', border: '#818cf8', text: '#e0e7ff', sub: '#a5b4fc88', dot: '#818cf8', stroke: '#818cf8' },
  outcome: { bg: '#041a0e', border: '#34d399', text: '#d1fae5', sub: '#6ee7b788', dot: '#34d399', stroke: '#34d399' },
  policy:  { bg: '#06200f', border: '#4ade80', text: '#dcfce7', sub: '#86efac88', dot: '#4ade80', stroke: '#4ade80' },
}

// ── Workflow definitions ───────────────────────────────────────────────────────

const OIDC_NODES = [
  {
    id: 'browser',
    label: 'Browser',
    sublabel: 'http://abc.authstack.local',
    type: 'start',
    x: 340, y: 20, w: 200, h: 44,
    detail: {
      badge: 'Trigger',
      description: 'User opens the ABC Wealth Portal. The React app calls /session-api/info — if no session, ProtectedRoute redirects to LoginPage.',
      files: ['portal/src/components/ProtectedRoute.jsx', 'portal/src/context/AuthContext.jsx'],
      responsibilities: [
        'Holds only the _abc_session httpOnly cookie — not the JWT',
        'React ProtectedRoute redirects unauthenticated users to LoginPage',
        'LoginPage sends user to /oauth2/sign_in via window.location.href',
        'After auth: BrowserRouter routes to /dashboard',
      ],
      technology: ['React 18', 'react-router-dom', 'BrowserRouter basename="/portal"'],
    },
  },
  {
    id: 'caddy1',
    label: 'Caddy Edge Proxy',
    sublabel: 'http://abc.authstack.local port 80',
    type: 'service',
    x: 290, y: 110, w: 300, h: 44,
    detail: {
      badge: 'Edge Proxy',
      description: 'Caddy receives the initial request and routes /oauth2/* to oauth2-proxy and /portal/* to the Vite dev server. Simulates Cloudflare / Azure Front Door.',
      files: ['docker/caddy/Caddyfile'],
      responsibilities: [
        'Route /oauth2/* to abc-oauth2-proxy:4180',
        'Route /portal/* to abc-portal:5173 (Vite)',
        'Route /auth/* to abc-keycloak:8080',
        'Single external entry point — all traffic through port 80',
      ],
      technology: ['Caddy 2.7-alpine', 'Reverse proxy', 'Docker bridge network'],
    },
  },
  {
    id: 'oauth2proxy1',
    label: 'oauth2-proxy',
    sublabel: 'Initiates OIDC Auth Code + PKCE flow',
    type: 'service',
    x: 260, y: 200, w: 360, h: 44,
    detail: {
      badge: 'BFF Session Broker',
      description: 'oauth2-proxy receives the sign_in request and initiates the OIDC Authorization Code + PKCE flow with Keycloak abc-realm. It generates the code_verifier and redirects the browser to Keycloak.',
      files: ['docker/oauth2-proxy/oauth2-proxy.cfg'],
      responsibilities: [
        'Generate PKCE code_verifier and code_challenge',
        'Redirect browser to Keycloak /auth endpoint with PKCE parameters',
        'Maintain state parameter for CSRF protection',
        'Await authorization code callback at /oauth2/callback',
      ],
      technology: ['oauth2-proxy v7.6.0', 'OIDC Auth Code + PKCE', 'CSRF state parameter'],
    },
  },
  {
    id: 'keycloak_sp',
    label: 'Keycloak SP Realm (abc-realm)',
    sublabel: 'Detects webseal-oidc federation — redirects to IDP',
    type: 'agent',
    x: 230, y: 290, w: 420, h: 44,
    detail: {
      badge: 'Service Provider',
      description: 'Keycloak abc-realm receives the OIDC authorization request. The ABC client is configured with the webseal-oidc identity provider enabled, so Keycloak automatically redirects the authentication to the webseal-sim realm (IDP).',
      files: ['scripts/setup_keycloak.py'],
      responsibilities: [
        'Receive OIDC authorization request from oauth2-proxy',
        'Detect ABC client has webseal-oidc IDP configured',
        'Redirect browser to webseal-sim realm login page',
        'After IDP callback: issue RS256 JWT with user claims',
        'Map federated identity to local abc-realm user session',
      ],
      technology: ['Keycloak 24.0', 'OIDC Identity Broker', 'RS256 JWT signing'],
    },
  },
  {
    id: 'keycloak_ws',
    label: 'Keycloak webseal-sim Realm',
    sublabel: 'Simulates Webseal / MyABCSSO — authenticates user',
    type: 'agent',
    x: 230, y: 380, w: 420, h: 44,
    detail: {
      badge: 'IDP Simulation',
      description: 'The webseal-sim realm simulates the on-premises Webseal / MyABCSSO identity provider. Users enter their ABC credentials here. This realm authenticates the user and returns an OIDC token to the abc-realm SP.',
      files: ['scripts/setup_keycloak.py'],
      responsibilities: [
        'Present Keycloak login form (simulating Webseal login page)',
        'Authenticate user with username + password (demo credentials)',
        'Issue OIDC ID token with sub claim to abc-realm',
        'Users: abc.user1, abc.user2, abc.user3, abc.admin',
        'Demonstrate: same credentials, modern OIDC token — zero user experience change',
      ],
      technology: ['Keycloak 24.0', 'webseal-sim realm', 'OIDC IDP mode'],
    },
  },
  {
    id: 'token_exchange',
    label: 'Token Exchange & Session Creation',
    sublabel: 'oauth2-proxy stores JWT in Valkey',
    type: 'gate',
    x: 250, y: 470, w: 380, h: 44,
    detail: {
      badge: 'Session Gate',
      description: 'After the Keycloak callback, oauth2-proxy exchanges the authorization code for a JWT. The JWT and refresh token are stored in Valkey under a random session ID. The browser receives only the httpOnly _abc_session cookie.',
      files: ['docker/oauth2-proxy/oauth2-proxy.cfg', 'docker-compose.yml'],
      responsibilities: [
        'Exchange authorization code + PKCE code_verifier for JWT at Keycloak /token',
        'Verify JWT signature against Keycloak RS256 public key',
        'Store JWT + refresh token in Valkey: SET session:{id} {jwt}',
        'Set _abc_session httpOnly cookie on browser response',
        'Browser never sees the JWT — only the opaque session cookie',
      ],
      technology: ['oauth2-proxy', 'Valkey/Redis SET', 'httpOnly cookie', 'PKCE code exchange'],
    },
  },
  {
    id: 'session_store1',
    label: 'Valkey Session Store',
    sublabel: 'JWT stored server-side · instant revocation possible',
    type: 'store',
    x: 270, y: 560, w: 340, h: 44,
    detail: {
      badge: 'Session Store',
      description: 'Valkey holds the JWT and refresh token server-side. The session key is the opaque value inside the _abc_session cookie. Deleting this key instantly revokes the session — the next request from the browser will get a 401.',
      files: ['docker-compose.yml'],
      responsibilities: [
        'Store JWT under key = session cookie value',
        'Store refresh token for transparent token renewal',
        'Enforce TTL matching Keycloak access token expiry',
        'On logout: delete the key — instant revocation',
        'AOF persistence — sessions survive container restart',
      ],
      technology: ['Valkey 8-alpine', 'Redis SET/DEL', 'AOF persistence', 'allkeys-lru eviction'],
    },
  },
  {
    id: 'auth_outcome',
    label: 'Authenticated Session',
    sublabel: 'Browser holds httpOnly cookie · JWT in Valkey · portal loads',
    type: 'outcome',
    x: 260, y: 650, w: 360, h: 44,
    detail: {
      badge: 'Outcome',
      description: 'Authentication is complete. The browser holds only the _abc_session httpOnly cookie. The React portal calls /session-api/info, which passes through APIM to return the user context. AuthContext stores user_id, user_tier, and accounts. The dashboard renders.',
      files: ['portal/src/context/AuthContext.jsx', 'portal/src/pages/Dashboard.jsx'],
      responsibilities: [
        'Browser holds _abc_session httpOnly cookie — not readable by JavaScript',
        'React AuthContext stores: user_id, user_email, user_tier, accounts[]',
        'All subsequent API calls automatically include the cookie',
        'Session revocable in <100ms by deleting the Valkey key',
      ],
      technology: ['httpOnly cookie', 'React AuthContext', 'Valkey session'],
    },
  },
]

const OIDC_EDGES = [
  { from: 'browser',       to: 'caddy1' },
  { from: 'caddy1',        to: 'oauth2proxy1' },
  { from: 'oauth2proxy1',  to: 'keycloak_sp' },
  { from: 'keycloak_sp',   to: 'keycloak_ws' },
  { from: 'keycloak_ws',   to: 'token_exchange' },
  { from: 'token_exchange', to: 'session_store1' },
  { from: 'session_store1', to: 'auth_outcome' },
]

const APIM_NODES = [
  {
    id: 'api_browser',
    label: 'Browser API Request',
    sublabel: 'GET /portal-api/accounts  (cookie sent automatically)',
    type: 'start',
    x: 290, y: 20, w: 300, h: 44,
    detail: {
      badge: 'Trigger',
      description: 'The React portal makes an API call with credentials:include. The _abc_session httpOnly cookie is automatically attached. The request hits Caddy at port 80.',
      files: ['portal/src/api/client.js'],
      responsibilities: [
        'api.get("/portal-api/accounts") called from React component',
        'credentials:"include" ensures httpOnly cookie is sent',
        'Content-Type: application/json header added by client.js',
        'On 401: client.js redirects to oauth2-proxy sign_in',
      ],
      technology: ['Fetch API', 'credentials:"include"', 'httpOnly cookie'],
    },
  },
  {
    id: 'api_caddy',
    label: 'Caddy',
    sublabel: 'Routes /portal-api/* to oauth2-proxy',
    type: 'service',
    x: 320, y: 110, w: 240, h: 44,
    detail: {
      badge: 'Edge Proxy',
      description: 'Caddy routes /portal-api/* to oauth2-proxy:4180, which will validate the session cookie before forwarding to APIM sim.',
      files: ['docker/caddy/Caddyfile'],
      responsibilities: ['Route /portal-api/* to abc-oauth2-proxy:4180'],
      technology: ['Caddy 2.7'],
    },
  },
  {
    id: 'api_proxy',
    label: 'oauth2-proxy Cookie Validator',
    sublabel: 'Validates _abc_session · fetches JWT from Valkey · injects headers',
    type: 'service',
    x: 200, y: 200, w: 480, h: 44,
    detail: {
      badge: 'Session Validator',
      description: 'oauth2-proxy validates the _abc_session cookie by looking up the session in Valkey. If valid, it retrieves the JWT and injects identity headers before forwarding to the upstream APIM sim.',
      files: ['docker/oauth2-proxy/oauth2-proxy.cfg'],
      responsibilities: [
        'Validate _abc_session cookie by looking up key in Valkey',
        'Retrieve JWT from Valkey — inject as x-auth-request-access-token header',
        'Inject x-auth-request-user (Keycloak sub claim)',
        'Inject x-auth-request-email header',
        'Forward enriched request to APIM sim upstream',
        'Return 401 if cookie invalid or Valkey key not found',
      ],
      technology: ['oauth2-proxy', 'Valkey/Redis GET', 'Header injection'],
    },
  },
  {
    id: 'apim_step1',
    label: '1. Extract Identity',
    sublabel: 'Read x-auth-request-* headers | fallback to Bearer token',
    type: 'agent',
    x: 200, y: 290, w: 480, h: 44,
    detail: {
      badge: 'APIM Step 1',
      description: 'APIM reads the identity from oauth2-proxy-injected headers. If no headers (M2M / Genesys flow), it falls back to parsing the Bearer token from the Authorization header.',
      files: ['apim-sim/src/main.py', 'apim-policies/01-jwt-validate.xml'],
      responsibilities: [
        'Read x-auth-request-user for user_id (Keycloak sub)',
        'Read x-auth-request-email for user_email',
        'Read x-auth-request-access-token for JWT',
        'Fallback: parse Bearer token for M2M flows',
        'Return 401 if no identity found',
      ],
      technology: ['FastAPI middleware', 'APIM policy 01-jwt-validate.xml'],
    },
  },
  {
    id: 'apim_step2',
    label: '2-3. Decode JWT + Fetch Accounts',
    sublabel: 'Extract user_tier | call Accounts API',
    type: 'agent',
    x: 200, y: 380, w: 480, h: 44,
    detail: {
      badge: 'APIM Steps 2-3',
      description: 'APIM decodes the JWT (without re-verifying the signature — already verified by oauth2-proxy) to extract user_tier, sub, and email. It then calls the Accounts API to get the user\'s account list.',
      files: ['apim-sim/src/main.py', 'accounts-api/src/main.py', 'apim-policies/02-accounts-claims.xml'],
      responsibilities: [
        'Decode JWT with options={"verify_signature": False}',
        'Extract: user_tier, sub, email claims',
        'Call GET /accounts/{user_id} on Accounts API (2s timeout)',
        'Build accounts list for AuthZ JWT claims',
        'On Accounts API failure: accounts defaults to []',
      ],
      technology: ['PyJWT', 'httpx AsyncClient', 'APIM policy 02-accounts-claims.xml'],
    },
  },
  {
    id: 'apim_step4',
    label: '4. Build AuthZ JWT',
    sublabel: 'HS256 · 15-min TTL · embeds account claims',
    type: 'agent',
    x: 200, y: 470, w: 480, h: 44,
    detail: {
      badge: 'APIM Step 4',
      description: 'APIM generates a short-lived AuthZ JWT (HS256, 15-minute TTL) containing the user\'s account IDs as claims. This JWT travels with the request to the domain service, providing account-level access control without further lookups.',
      files: ['apim-sim/src/main.py', 'apim-policies/03-authz-token.xml'],
      responsibilities: [
        'Build payload: iss=abc-apim, sub=user_id, email, user_tier, accounts[], iat, exp',
        'Sign with AUTHZ_SIGNING_KEY using HS256 (RSA in production)',
        'TTL: exp = now + 900 seconds (15 minutes)',
        'Add to x-authz-token header on the forwarded request',
        'Downstream services can verify this JWT independently',
      ],
      technology: ['PyJWT HS256', 'APIM policy 03-authz-token.xml'],
    },
  },
  {
    id: 'opa_check',
    label: '5. OPA Policy Check',
    sublabel: 'POST /v1/data/abc_authz/allow · fail-closed',
    type: 'policy',
    x: 200, y: 560, w: 480, h: 44,
    detail: {
      badge: 'APIM Step 5',
      description: 'APIM sends the request context to OPA. OPA evaluates all 15 Rego rules and returns true or false. If OPA is unreachable, times out, or returns a non-200 status, APIM denies the request (fail-closed).',
      files: ['docker/opa/policies/abc_authz.rego', 'apim-sim/src/main.py', 'apim-policies/04-opa-enforce.xml'],
      responsibilities: [
        'Build input: {path, method, user_id, user_tier, accounts}',
        'POST to OPA /v1/data/abc_authz/allow (2s timeout)',
        'Evaluate 15 Rego allow rules — default deny',
        'Rule 4: account_from_path() checks account ownership',
        'Rule 6-7: tier check for reports/transactions',
        'Rule 8: admin tier for /api/admin/* and /portal-api/admin/*',
        'Return 403 on deny or any error',
      ],
      technology: ['OPA 0.63.0', 'Rego', 'httpx AsyncClient', 'fail-closed'],
    },
  },
  {
    id: 'rate_limit',
    label: '6. Rate Limit Check',
    sublabel: 'Redis sorted-set sliding window · 429 on exceed',
    type: 'gate',
    x: 200, y: 650, w: 480, h: 44,
    detail: {
      badge: 'APIM Step 6',
      description: 'APIM checks the user\'s request rate against the tier limit using a Redis sorted-set sliding window. The pipeline ZREMRANGEBYSCORE + ZCARD + ZADD + EXPIRE runs atomically. Admin tier skips Redis entirely.',
      files: ['apim-sim/src/main.py', 'apim-policies/05-header-inject-rate-limit.xml'],
      responsibilities: [
        'Admin tier: skip check, return (True, 9999)',
        'ZREMRANGEBYSCORE: prune timestamps older than now-60s',
        'ZCARD: count requests in last 60 seconds',
        'If count >= tier_limit: return 429 Too Many Requests',
        'ZADD: record current timestamp',
        'EXPIRE: set TTL to 61 seconds',
      ],
      technology: ['redis.asyncio', 'Pipeline transaction', 'Sorted set ZRANGEBYSCORE'],
    },
  },
  {
    id: 'header_inject',
    label: '7-8. Header Inject + Proxy',
    sublabel: 'x-user-id, x-user-tier, x-accounts, x-authz-token injected',
    type: 'agent',
    x: 200, y: 740, w: 480, h: 44,
    detail: {
      badge: 'APIM Steps 7-8',
      description: 'APIM injects the enriched identity headers and reverse-proxies the request to the appropriate backend service. Domain services trust these headers completely — they contain zero auth code.',
      files: ['apim-sim/src/main.py', 'apim-policies/06-wildcard-routing.xml'],
      responsibilities: [
        'Inject x-user-id (Keycloak sub)',
        'Inject x-user-email',
        'Inject x-user-tier (basic | premium | admin | m2m)',
        'Inject x-accounts (JSON array of account IDs)',
        'Inject x-authz-token (short-lived AuthZ JWT)',
        'Inject x-gateway: "apim-sim"',
        'Route to Domain API (/api/*) or Portal API (/portal-api/*)',
      ],
      technology: ['httpx AsyncClient', 'Header injection', 'Reverse proxy'],
    },
  },
  {
    id: 'domain_result',
    label: 'Domain / Portal API Response',
    sublabel: 'Zero auth code · trusts APIM headers · returns data',
    type: 'outcome',
    x: 270, y: 830, w: 340, h: 44,
    detail: {
      badge: 'Outcome',
      description: 'The domain or portal API reads the injected headers, performs business logic, and returns the response. No auth code exists in these services — the gateway enforced all access control decisions.',
      files: ['domain-api/src/main.py', 'portal-api/src/main.py'],
      responsibilities: [
        'Read identity from APIM-injected headers (get_ctx / get_user_context)',
        'Execute business logic — portfolio data, account detail, reports',
        'Defence-in-depth: account detail checks x-accounts header',
        'Return JSON response to APIM for forwarding to browser',
      ],
      technology: ['FastAPI', 'Zero auth code', 'Header trust model'],
    },
  },
]

const APIM_EDGES = [
  { from: 'api_browser', to: 'api_caddy' },
  { from: 'api_caddy',   to: 'api_proxy' },
  { from: 'api_proxy',   to: 'apim_step1' },
  { from: 'apim_step1',  to: 'apim_step2' },
  { from: 'apim_step2',  to: 'apim_step4' },
  { from: 'apim_step4',  to: 'opa_check' },
  { from: 'opa_check',   to: 'rate_limit' },
  { from: 'rate_limit',  to: 'header_inject' },
  { from: 'header_inject', to: 'domain_result' },
]

const WORKFLOWS = [
  { id: 'oidc', label: 'OIDC Authentication Flow', description: 'Browser login through OIDC federation — Keycloak SP + Webseal-sim IDP — resulting in a server-side session with no JWT in the browser.', nodes: OIDC_NODES, edges: OIDC_EDGES, canvasH: 730 },
  { id: 'apim', label: 'API Enforcement Pipeline', description: 'Every authenticated API call passes through the 8-step APIM enforcement pipeline: identity extraction, JWT decode, account lookup, AuthZ JWT build, OPA check, rate limit, header injection, and proxy.', nodes: APIM_NODES, edges: APIM_EDGES, canvasH: 910 },
]

// ── Edge rendering ─────────────────────────────────────────────────────────────
function EdgePath({ from, to, nodes, dashed }) {
  const fn = nodes.find(n => n.id === from)
  const tn = nodes.find(n => n.id === to)
  if (!fn || !tn) return null

  const x1 = fn.x + fn.w / 2
  const y1 = fn.y + fn.h
  const x2 = tn.x + tn.w / 2
  const y2 = tn.y
  const mid = (y1 + y2) / 2
  const path = `M ${x1},${y1} C ${x1},${mid} ${x2},${mid} ${x2},${y2}`

  const stroke = NODE_STYLE[tn.type]?.stroke ?? '#60a5fa'

  return (
    <g>
      <defs>
        <marker id={`arrow-${from}-${to}`} markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
          <polygon points="0 0, 8 4, 0 8" fill={stroke} opacity={0.7} />
        </marker>
      </defs>
      <path
        d={path}
        fill="none"
        stroke={stroke}
        strokeWidth={1.5}
        strokeOpacity={0.5}
        strokeDasharray={dashed ? '6 3' : undefined}
        markerEnd={`url(#arrow-${from}-${to})`}
      />
    </g>
  )
}

// ── Node rendering ─────────────────────────────────────────────────────────────
function WFNode({ node, selected, onClick }) {
  const s = NODE_STYLE[node.type]
  const isSel = selected === node.id

  return (
    <foreignObject x={node.x} y={node.y} width={node.w} height={node.h}>
      <Box
        onClick={(e) => { e.stopPropagation(); onClick(node.id) }}
        sx={{
          height: '100%',
          bgcolor: s.bg,
          border: `1px solid ${isSel ? s.dot : s.border}`,
          outline: isSel ? `2px solid ${s.dot}` : 'none',
          borderRadius: 1,
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          px: 1.5,
          gap: 1,
          transition: 'all 0.12s',
          '&:hover': { borderColor: s.dot },
        }}
      >
        <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: s.dot, flexShrink: 0 }} />
        <Box>
          <Typography variant="caption" sx={{ color: s.text, fontWeight: 700, lineHeight: 1.1, display: 'block', fontSize: 11 }}>
            {node.label}
          </Typography>
          {node.sublabel && (
            <Typography variant="caption" sx={{ color: s.sub, fontSize: 9, fontFamily: 'monospace', lineHeight: 1.2 }}>
              {node.sublabel}
            </Typography>
          )}
        </Box>
      </Box>
    </foreignObject>
  )
}

// ── Legend ────────────────────────────────────────────────────────────────────
const LEGEND = [
  { type: 'start',   label: 'Trigger' },
  { type: 'service', label: 'Service' },
  { type: 'agent',   label: 'Pipeline Step' },
  { type: 'gate',    label: 'Gate / Check' },
  { type: 'store',   label: 'Data Store' },
  { type: 'policy',  label: 'Policy Engine' },
  { type: 'outcome', label: 'Outcome' },
]

// ── Detail Panel ──────────────────────────────────────────────────────────────
function NodeDetail({ node, onClose }) {
  if (!node) return null
  const s = NODE_STYLE[node.type]
  const d = node.detail

  return (
    <Box sx={{ width: 360, p: 3, bgcolor: '#0b1120', height: '100%', overflowY: 'auto' }}>
      <Box display="flex" alignItems="flex-start" justifyContent="space-between" mb={2}>
        <Box>
          <Chip label={d.badge} size="small" sx={{ bgcolor: `${s.dot}22`, color: s.dot, fontWeight: 700, fontSize: 10, height: 20, mb: 0.5 }} />
          <Typography variant="subtitle1" sx={{ color: s.text, fontWeight: 700 }}>{node.label}</Typography>
          {node.sublabel && (
            <Typography variant="caption" sx={{ color: s.sub, fontFamily: 'monospace', fontSize: 10 }}>{node.sublabel}</Typography>
          )}
        </Box>
        <IconButton size="small" onClick={onClose} sx={{ color: '#64748b', mt: -0.5 }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>

      <Divider sx={{ borderColor: '#1e293b', mb: 2 }} />

      <Typography variant="body2" sx={{ color: '#94a3b8', lineHeight: 1.7, mb: 2 }}>
        {d.description}
      </Typography>

      <Typography variant="caption" sx={{ color: s.dot, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', mb: 1 }}>
        Responsibilities
      </Typography>
      <Stack spacing={0.5} mb={2}>
        {d.responsibilities.map((r, i) => (
          <Box key={i} display="flex" gap={1} alignItems="flex-start">
            <Box sx={{ width: 4, height: 4, borderRadius: '50%', bgcolor: s.dot, mt: 0.85, flexShrink: 0 }} />
            <Typography variant="caption" sx={{ color: '#94a3b8', lineHeight: 1.7 }}>{r}</Typography>
          </Box>
        ))}
      </Stack>

      <Typography variant="caption" sx={{ color: s.dot, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', mb: 1 }}>
        Source Files
      </Typography>
      <Stack spacing={0.4} mb={2}>
        {d.files.map((f, i) => (
          <Typography key={i} variant="caption" sx={{ color: '#60a5fa', fontFamily: 'monospace', fontSize: 10 }}>{f}</Typography>
        ))}
      </Stack>

      <Typography variant="caption" sx={{ color: s.dot, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', mb: 1 }}>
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
export default function WorkflowPage() {
  const [activeTab, setActiveTab]   = useState(0)
  const [selected,  setSelected]    = useState(null)
  const wf    = WORKFLOWS[activeTab]
  const selNode = wf.nodes.find(n => n.id === selected) ?? null

  return (
    <Box sx={{ display: 'flex', height: 'calc(100vh - 64px)', overflow: 'hidden' }}>
      {/* ── Main content ─────────────────────────────────────────── */}
      <Box sx={{ flex: 1, overflowY: 'auto', p: 3, bgcolor: '#080f1a' }} onClick={() => setSelected(null)}>
        {/* Header */}
        <Typography variant="h4" fontWeight={700} sx={{ color: '#f1f5f9', mb: 0.5 }}>
          Workflow
        </Typography>
        <Typography variant="body2" sx={{ color: '#64748b', mb: 2 }}>
          Interactive flow diagrams — click any node for detailed description and source files.
        </Typography>

        {/* Tabs */}
        <Tabs
          value={activeTab}
          onChange={(_, v) => { setActiveTab(v); setSelected(null) }}
          sx={{ mb: 1, '& .MuiTab-root': { color: '#64748b', textTransform: 'none', fontWeight: 600 }, '& .Mui-selected': { color: '#60a5fa' }, '& .MuiTabs-indicator': { bgcolor: '#60a5fa' } }}
        >
          {WORKFLOWS.map((w, i) => <Tab key={w.id} label={w.label} />)}
        </Tabs>

        <Typography variant="body2" sx={{ color: '#475569', mb: 2, fontStyle: 'italic' }}>
          {wf.description}
        </Typography>

        {/* Legend */}
        <Box display="flex" gap={2} flexWrap="wrap" mb={2}>
          {LEGEND.map(l => (
            <Box key={l.type} display="flex" alignItems="center" gap={0.7}>
              <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: NODE_STYLE[l.type].dot }} />
              <Typography variant="caption" sx={{ color: '#64748b', fontSize: 10 }}>{l.label}</Typography>
            </Box>
          ))}
        </Box>

        {/* Canvas */}
        <Card sx={{ bgcolor: '#0b1422', border: '1px solid #1e293b', overflowX: 'auto' }}>
          <Box sx={{ p: 2 }}>
            <svg width={880} height={wf.canvasH} style={{ display: 'block', margin: '0 auto' }}>
              {wf.edges.map(e => (
                <EdgePath key={`${e.from}-${e.to}`} {...e} nodes={wf.nodes} />
              ))}
              {wf.nodes.map(n => (
                <WFNode key={n.id} node={n} selected={selected} onClick={setSelected} />
              ))}
            </svg>
          </Box>
        </Card>
      </Box>

      {/* ── Detail Drawer ─────────────────────────────────────────── */}
      <Drawer
        anchor="right"
        open={!!selNode}
        onClose={() => setSelected(null)}
        variant="persistent"
        sx={{ '& .MuiDrawer-paper': { position: 'relative', border: 'none' } }}
      >
        <NodeDetail node={selNode} onClose={() => setSelected(null)} />
      </Drawer>
    </Box>
  )
}
