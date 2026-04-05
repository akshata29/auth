/**
 * ABC Security Architecture Demo — Frontend App
 * ================================================
 * Uses the browser's native session cookie (set by oauth2-proxy after OIDC login).
 * All API calls go through:
 *   Browser → Caddy → oauth2-proxy (cookie validation) → APIM sim → Domain API
 *
 * The browser never holds a JWT — only an opaque httpOnly session cookie.
 */

"use strict";

// ── State ─────────────────────────────────────────────────────────────────────
let sessionData = null;
let logEntries  = [];

// ── Stack health check ────────────────────────────────────────────────────────
async function checkStackHealth() {
  const dot  = document.getElementById("stackStatus");
  const text = document.getElementById("stackStatusText");
  try {
    const r = await fetch("/api/health", { credentials: "include" });
    if (r.ok) {
      dot.className  = "status-dot ok";
      text.textContent = "Stack operational";
    } else {
      throw new Error(r.status);
    }
  } catch (e) {
    dot.className  = "status-dot err";
    text.textContent = "Stack unreachable";
  }
}

// ── Session management ────────────────────────────────────────────────────────

/**
 * login() — triggers OIDC Auth Code + PKCE redirect via oauth2-proxy.
 * The user is redirected to Keycloak SP → Keycloak redirects to Webseal IDP.
 * After successful auth, oauth2-proxy sets an httpOnly session cookie.
 */
function login(username, password) {
  // Mark the selected card
  document.querySelectorAll(".user-card").forEach(c => c.classList.remove("active"));
  event.currentTarget.classList.add("active");

  // Redirect to oauth2-proxy sign-in (initiates OIDC Auth Code + PKCE)
  // oauth2-proxy will redirect to Keycloak SP, which redirects to Webseal IDP.
  // After auth, oauth2-proxy redirects back here and sets the session cookie.
  const returnUrl = encodeURIComponent(window.location.pathname);
  window.location.href = `/oauth2/sign_in?rd=${returnUrl}`;
}

function logout() {
  // Calls oauth2-proxy sign-out, which deletes the session from Valkey and
  // clears the browser cookie. Instant revocation — no JWT expiry gap.
  window.location.href = `/oauth2/sign_out?rd=${encodeURIComponent("/")}`;
}

async function refreshSession() {
  try {
    const r = await fetch("/session-api/info", {
      credentials: "include",
      headers: { "Accept": "application/json" },
    });
    if (!r.ok) {
      sessionData = null;
      document.getElementById("sessionPanel").classList.add("hidden");
      return;
    }
    sessionData = await r.json();
    renderSessionPanel(sessionData);
  } catch (e) {
    // Not authenticated yet
    sessionData = null;
    document.getElementById("sessionPanel").classList.add("hidden");
  }
}

function renderSessionPanel(s) {
  const panel = document.getElementById("sessionPanel");
  panel.classList.remove("hidden");

  document.getElementById("sess-user").textContent    = s.user_id    || "—";
  document.getElementById("sess-email").textContent   = s.user_email || "—";
  document.getElementById("sess-tier").textContent    = s.user_tier  || "—";
  document.getElementById("sess-accounts").textContent = (s.accounts || []).join(", ") || "none";
  document.getElementById("sess-gateway").textContent  = s.gateway   || "—";

  if (s.authz_exp) {
    const expDate = new Date(s.authz_exp * 1000);
    const remainSec = Math.round((expDate - Date.now()) / 1000);
    document.getElementById("sess-exp").textContent =
      `${expDate.toISOString()} (${remainSec}s remaining)`;
  }

  // Highlight the matching user card
  document.querySelectorAll(".user-card").forEach(c => {
    c.classList.toggle("active", c.querySelector(".user-name")?.textContent === s.user_id);
  });
}

// ── Account-level dynamic call ────────────────────────────────────────────────

function callOwnAccount() {
  if (!sessionData || !sessionData.accounts || sessionData.accounts.length === 0) {
    addLog("GET", "/api/accounts/{own}", null,
           "Login first — no session data available", "CLIENT");
    return;
  }
  const accountId = sessionData.accounts[0];
  callApi("GET", `/api/accounts/${accountId}`, `account detail — ${accountId} (in your claims)`);
}

// ── API calls ─────────────────────────────────────────────────────────────────

async function callApi(method, path, description) {
  const start = performance.now();

  let status     = null;
  let statusText = null;
  let body       = null;
  let enforcer   = null;

  try {
    const r = await fetch(path, {
      method,
      credentials: "include",
      headers: { "Accept": "application/json", "Content-Type": "application/json" },
    });
    status     = r.status;
    statusText = r.statusText;
    const ct   = r.headers.get("content-type") || "";
    body       = ct.includes("json") ? await r.json() : await r.text();
    if (body && typeof body === "object") {
      enforcer = body.enforced_by || null;
    }
  } catch (e) {
    status     = 0;
    statusText = "Network error";
    body       = { error: e.message };
  }

  const elapsed = Math.round(performance.now() - start);
  addLog(method, path, status, body, enforcer, elapsed, description);
}

// ── Stress test ───────────────────────────────────────────────────────────────

async function stressTest(count) {
  const btn = document.getElementById("stressBtn");
  btn.disabled = true;
  btn.textContent = `Firing ${count} requests...`;

  const promises = Array.from({ length: count }, (_, i) =>
    callApi("GET", "/api/profile", `stress test request #${i + 1}`)
  );
  await Promise.all(promises);

  btn.disabled = false;
  btn.innerHTML = `&#9889; Fire ${count} rapid requests <span class="btn-badge">basic: 429 after 20 &middot; premium: survives</span>`;
}

// ── Request log ───────────────────────────────────────────────────────────────

function addLog(method, path, status, body, enforcer, elapsed, description) {
  const now = new Date().toISOString().substr(11, 8);

  const entry = { ts: now, method, path, status, body, enforcer, elapsed, description };
  logEntries.unshift(entry);

  const log = document.getElementById("requestLog");
  const empty = log.querySelector(".log-empty");
  if (empty) empty.remove();

  const el = document.createElement("div");
  el.className = "log-entry";

  const statusClass = !status ? "s5" :
    status < 300 ? "s2" : status < 400 ? "s3" : status < 500 ? "s4" : "s5";

  const bodyStr = typeof body === "object"
    ? JSON.stringify(body, null, 2)
    : String(body || "");

  el.innerHTML = `
    <span class="log-time">${now}</span>
    <span class="log-method">${method}</span>
    <span class="log-path">${path}${description ? ` <span style="color:var(--text-muted);font-family:var(--font);font-size:11px;"># ${description}</span>` : ""}</span>
    <span class="log-status ${statusClass}">${status || "ERR"}</span>
    ${enforcer ? `<span class="log-enforcer">by ${enforcer}</span>` : ""}
    <div class="log-body">${escHtml(bodyStr)}</div>
  `;

  log.prepend(el);
}

function clearLog() {
  logEntries = [];
  const log = document.getElementById("requestLog");
  log.innerHTML = `<div class="log-empty">No requests yet. Authenticate and try an endpoint above.</div>`;
}

function escHtml(str) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// ── Init ──────────────────────────────────────────────────────────────────────

(async function init() {
  await checkStackHealth();
  await refreshSession();

  // Poll session state every 5s to show AuthZ token expiry countdown
  setInterval(refreshSession, 5000);
  setInterval(checkStackHealth, 30000);
})();
