# abc_authz.rego — ABC Authorization Policies
# Evaluated by OPA on every protected request from APIM.
#
# Input contract (sent by APIM / apim-sim):
# {
#   "input": {
#     "path":      "/api/accounts/ACC001",
#     "method":    "GET",
#     "user_id":   "abc.user1",
#     "user_email":"abc.user1@abc.com",
#     "user_tier": "basic" | "premium" | "admin",
#     "accounts":  ["ACC001", "ACC002"]   -- accounts from AuthZ JWT claims
#   }
# }
#
# OPA returns: { "result": true | false }
# APIM is fail-closed: OPA unreachable or non-200 => deny

package abc_authz

import future.keywords.if
import future.keywords.in

# ── Default: deny all ─────────────────────────────────────────────────────────
default allow := false

# ── 1. Public health endpoint — no auth required ──────────────────────────────
allow if {
    input.path in {"/api/health", "/health"}
}

# ── 2. Session info — any authenticated user ─────────────────────────────────
allow if {
    input.path == "/session-api/info"
    input.user_id != ""
}

# ── 3. User profile — any authenticated user ─────────────────────────────────
allow if {
    input.method == "GET"
    input.path == "/api/profile"
    input.user_id != ""
}

# ── 4. Account access — user must own the account (account-level AuthZ) ──────
# This implements the ABC requirement:
#   "Validate user input in the request against the JWT which has the account claims"
allow if {
    input.method in {"GET", "POST"}
    startswith(input.path, "/api/accounts/")
    account_id := account_from_path(input.path)
    account_id in input.accounts
}

# ── 5. Account list — any authenticated user can see their own account list ───
allow if {
    input.method == "GET"
    input.path == "/api/accounts"
    input.user_id != ""
}

# ── 6. Reporting endpoints — premium and admin only ──────────────────────────
allow if {
    input.user_tier in {"premium", "admin"}
    startswith(input.path, "/api/reports")
}

# ── 7. Transaction history — premium and admin only ──────────────────────────
allow if {
    input.user_tier in {"premium", "admin"}
    startswith(input.path, "/api/transactions")
    account_id := account_from_path(input.path)
    account_id in input.accounts
}

# ── 8. Admin endpoints — admin tier only ─────────────────────────────────────
allow if {
    input.user_tier == "admin"
    startswith(input.path, "/api/admin")
}

# ── Portal API rules (mirror /api/* for /portal-api/*) ───────────────────────

# 9. Portal health — public
allow if {
    input.path == "/portal-api/health"
}

# 10. Portal me / dashboard / accounts list — any authenticated user
allow if {
    input.method == "GET"
    input.path in {"/portal-api/me", "/portal-api/dashboard", "/portal-api/accounts"}
    input.user_id != ""
}

# 11. Portal account detail — user must own the account
allow if {
    input.method == "GET"
    startswith(input.path, "/portal-api/accounts/")
    not endswith(input.path, "/transactions")
    not endswith(input.path, "/transfer")
    account_id := account_from_path(input.path)
    account_id in input.accounts
}

# 12. Portal transactions — premium / admin, account must be owned
allow if {
    input.method == "GET"
    startswith(input.path, "/portal-api/accounts/")
    endswith(input.path, "/transactions")
    input.user_tier in {"premium", "admin"}
    account_id := account_from_path(input.path)
    account_id in input.accounts
}

# 13. Portal transfer — premium / admin, source account must be owned
allow if {
    input.method == "POST"
    startswith(input.path, "/portal-api/accounts/")
    endswith(input.path, "/transfer")
    input.user_tier in {"premium", "admin"}
    account_id := account_from_path(input.path)
    account_id in input.accounts
}

# 14. Portal reports — premium / admin
allow if {
    input.user_tier in {"premium", "admin"}
    startswith(input.path, "/portal-api/reports")
}

# 15. Portal admin — admin only
allow if {
    input.user_tier == "admin"
    startswith(input.path, "/portal-api/admin")
}

# ── 9. Genesys / external consumer M2M — client_credentials grant ────────────
# External consumers (Genesys) use client_credentials, not user sessions.
# They are identified by user_tier == "m2m" and a service account in claims.
allow if {
    input.user_tier == "m2m"
    input.method == "GET"
    startswith(input.path, "/api/domain/")
}

# ── Helper: extract account ID from /api/accounts/{id} or /api/transactions/{id} ──
account_from_path(path) := account_id if {
    parts := split(path, "/")
    count(parts) >= 4
    account_id := parts[3]
    account_id != ""
}

# ── Deny reason metadata (surfaced in APIM 403 response body) ─────────────────
deny_reason["account_not_authorized"] if {
    startswith(input.path, "/api/accounts/")
    account_id := account_from_path(input.path)
    not (account_id in input.accounts)
}

deny_reason["insufficient_tier"] if {
    startswith(input.path, "/api/reports")
    not (input.user_tier in {"premium", "admin"})
}

deny_reason["admin_required"] if {
    startswith(input.path, "/api/admin")
    input.user_tier != "admin"
}
