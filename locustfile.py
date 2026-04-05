"""
Locust Load Test — ABC Auth Demo
==================================
Tests the full authenticated API flow through the BFF session layer.

Usage (matches the VS Code task configuration):
  locust -f locustfile.py -u 10 -r 2 --run-time 1m

For headless runs the tests use a pre-seeded session cookie obtained via
a direct APIM sim call — bypassing the OIDC browser flow since Locust
cannot drive interactive OAuth redirects.

To produce a session cookie manually for testing:
  1. Open http://abc.authstack.local in a browser and log in
  2. Copy the _abc_session cookie value from DevTools
  3. Set it in TEST_SESSION_COOKIE below (or via env var)

Alternatively, if oauth2-proxy is configured with ROPC support, the
BFF-Login task logs in directly with username/password.
"""

import json
import os
import time
from locust import HttpUser, task, between, events
from locust.exception import StopUser


# ── Configuration ──────────────────────────────────────────────────────────────
HOST             = os.getenv("LOCUST_HOST",    "http://abc.authstack.local")
BASIC_USER       = os.getenv("BASIC_USER",     "abc.user1")
BASIC_PASS       = os.getenv("BASIC_PASS",     "Password1!")
PREMIUM_USER     = os.getenv("PREMIUM_USER",   "abc.user2")
PREMIUM_PASS     = os.getenv("PREMIUM_PASS",   "Password2!")
ADMIN_USER       = os.getenv("ADMIN_USER",     "abc.admin")
ADMIN_PASS       = os.getenv("ADMIN_PASS",     "AdminPass!")

# Pre-seeded session cookie (optional — used when OIDC browser flow is not available)
TEST_SESSION_COOKIE = os.getenv("TEST_SESSION_COOKIE", "")


# ── Base user class ────────────────────────────────────────────────────────────
class ABCAuthUser(HttpUser):
    """Simulates a ABC authenticated user making API calls."""
    host     = HOST
    abstract = True

    def on_start(self):
        """Check stack health before running tasks."""
        with self.client.get("/api/health", catch_response=True, name="health") as r:
            if r.status_code != 200:
                r.failure(f"Stack not ready: {r.status_code}")
        # Inject session cookie if provided
        if TEST_SESSION_COOKIE:
            self.client.cookies.set("_abc_session", TEST_SESSION_COOKIE,
                                    domain="abc.authstack.local")


# ── Basic tier user (rate-limited to 20 req/min) ───────────────────────────────
class BasicUser(ABCAuthUser):
    """
    Simulates a basic-tier ABC user.
    Rate limit: 20 req/min — expect 429 under stress.
    """
    wait_time = between(2, 5)

    @task(3)
    def get_profile(self):
        with self.client.get("/api/profile", catch_response=True,
                             name="/api/profile [basic]") as r:
            if r.status_code == 401:
                r.failure("Unauthenticated — set TEST_SESSION_COOKIE")

    @task(5)
    def get_accounts(self):
        with self.client.get("/api/accounts", catch_response=True,
                             name="/api/accounts [basic]") as r:
            if r.status_code not in (200, 429):
                r.failure(f"Unexpected status {r.status_code}")

    @task(4)
    def get_own_account(self):
        """Attempts to access a valid account from the user's claims."""
        # This will succeed for abc.user1's accounts
        with self.client.get("/api/accounts/ACC001001", catch_response=True,
                             name="/api/accounts/{id} [own]") as r:
            if r.status_code not in (200, 429):
                r.failure(f"Unexpected status {r.status_code}")

    @task(1)
    def get_unauthorized_account(self):
        """Tries to access an account NOT in this user's claims — OPA should deny with 403."""
        with self.client.get("/api/accounts/ACC999999", catch_response=True,
                             name="/api/accounts/{id} [deny-403]") as r:
            if r.status_code == 403:
                r.success()   # 403 is the correct OPA-denied response
            elif r.status_code == 200:
                r.failure("SECURITY: account access should have been denied by OPA!")
            elif r.status_code == 429:
                r.success()   # Rate limited — acceptable

    @task(1)
    def try_premium_endpoint(self):
        """Basic tier should receive 403 on premium endpoint from OPA."""
        with self.client.get("/api/reports/summary", catch_response=True,
                             name="/api/reports/summary [tier-deny-403]") as r:
            if r.status_code == 403:
                r.success()
            elif r.status_code == 200:
                r.failure("SECURITY: basic user reached premium endpoint!")
            elif r.status_code == 429:
                r.success()

    @task(1)
    def health(self):
        with self.client.get("/api/health", name="/api/health [public]"):
            pass


# ── Premium tier user ──────────────────────────────────────────────────────────
class PremiumUser(ABCAuthUser):
    """
    Simulates a premium-tier ABC user.
    Rate limit: 100 req/min — survives stress tests that 429 basic users.
    """
    wait_time = between(1, 3)

    @task(3)
    def get_profile(self):
        with self.client.get("/api/profile", name="/api/profile [premium]"):
            pass

    @task(4)
    def get_accounts(self):
        with self.client.get("/api/accounts", name="/api/accounts [premium]"):
            pass

    @task(4)
    def get_reports_summary(self):
        with self.client.get("/api/reports/summary",
                             name="/api/reports/summary [premium]") as r:
            if r.status_code not in (200, 429):
                r.failure(f"Unexpected {r.status_code}")

    @task(2)
    def get_reports_performance(self):
        with self.client.get("/api/reports/performance",
                             name="/api/reports/performance [premium]"):
            pass

    @task(1)
    def try_admin_endpoint(self):
        """Premium tier cannot access admin endpoints — OPA denies with 403."""
        with self.client.get("/api/admin/users", catch_response=True,
                             name="/api/admin/users [tier-deny-403]") as r:
            if r.status_code == 403:
                r.success()
            elif r.status_code == 200:
                r.failure("SECURITY: premium user reached admin endpoint!")


# ── Rate limit stress test user ────────────────────────────────────────────────
class RateLimitStressUser(ABCAuthUser):
    """
    Fires as fast as possible to trigger rate limiting.
    basic tier should receive 429 after 20 req/min.
    """
    wait_time = between(0.1, 0.5)

    @task
    def rapid_profile(self):
        with self.client.get("/api/profile", catch_response=True,
                             name="/api/profile [rate-limit-test]") as r:
            if r.status_code == 429:
                r.success()   # Rate limiting is working correctly


# ── Session info probe ─────────────────────────────────────────────────────────
class SessionProbeUser(ABCAuthUser):
    """Monitors session state and AuthZ token refresh."""
    wait_time = between(5, 10)

    @task
    def check_session(self):
        with self.client.get("/session-api/info", catch_response=True,
                             name="/session-api/info") as r:
            if r.status_code == 200:
                data = r.json()
                if not data.get("accounts"):
                    r.failure("Session has no account claims")
            elif r.status_code == 401:
                r.failure("Session not found — cookie may have expired")
