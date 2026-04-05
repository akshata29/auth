"""
Domain API — ABC Auth Demo
===========================
Demo ABC backend. Contains ZERO authentication / authorisation code.

All identity and access decisions are made at the APIM gateway layer.
This service trusts the headers APIM injects — this trust is enforced at
the network level (only APIM can reach this container).

Headers injected by APIM on every authenticated request:
  x-user-id            Keycloak sub claim (user login name)
  x-user-email         User's email address
  x-user-tier          basic | premium | admin | m2m
  x-authz-token        Short-lived JWT with account claims (15 min TTL)
  x-accounts           JSON array of account IDs the user owns
  x-gateway            "apim-sim" or "apim-gateway" (origin marker)
  x-authenticated-user Duplicate of x-user-id

Endpoints:
  GET  /api/health                     — public liveness probe
  GET  /api/profile                    — user profile (any auth'd user)
  GET  /api/accounts                   — user's account list
  GET  /api/accounts/{account_id}      — single account detail
  POST /api/accounts/{account_id}/transfer — initiate transfer (premium+)
  GET  /api/reports/summary            — portfolio summary (premium+)
  GET  /api/reports/performance        — performance history (premium+)
  GET  /api/transactions/{account_id}  — transaction history (premium+)
  GET  /api/admin/users                — all users (admin only)
  GET  /api/admin/audit                — audit log (admin only)
"""

import json
import time
from datetime import date, timedelta
from typing import Optional

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="ABC Domain API", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


# ── Helper: read injected user context ────────────────────────────────────────

def get_user_context(request: Request) -> dict:
    """Read the identity headers APIM injected. No auth logic here."""
    accounts_raw = request.headers.get("x-accounts", "[]")
    try:
        accounts = json.loads(accounts_raw)
    except Exception:
        accounts = []
    return {
        "user_id":   request.headers.get("x-user-id", "unknown"),
        "email":     request.headers.get("x-user-email", ""),
        "tier":      request.headers.get("x-user-tier", "basic"),
        "accounts":  accounts,
        "gateway":   request.headers.get("x-gateway", "unknown"),
    }


# ── Mock data helpers ─────────────────────────────────────────────────────────

ACCOUNT_DATA = {
    "ACC001001": {"id": "ACC001001", "type": "IRA",  "name": "Traditional IRA",      "value": 142500.00, "ytd_return": 8.4},
    "ACC001002": {"id": "ACC001002", "type": "BROK", "name": "Brokerage Account",     "value": 38200.50,  "ytd_return": 12.1},
    "ACC001003": {"id": "ACC001003", "type": "401K", "name": "401(k) Employer Plan",  "value": 287600.75, "ytd_return": 9.7},
    "ACC002001": {"id": "ACC002001", "type": "IRA",  "name": "Roth IRA",              "value": 95300.00,  "ytd_return": 7.2},
    "ACC002002": {"id": "ACC002002", "type": "HSA",  "name": "Health Savings Account","value": 4200.00,   "ytd_return": 3.1},
    "ACC003001": {"id": "ACC003001", "type": "BROK", "name": "Joint Brokerage",       "value": 512000.00, "ytd_return": 15.3},
    "ACC003002": {"id": "ACC003002", "type": "401K", "name": "ABC 401(k) Plan",      "value": 1250000.00,"ytd_return": 10.8},
    "ACC003003": {"id": "ACC003003", "type": "IRA",  "name": "Rollover IRA",          "value": 320000.00, "ytd_return": 9.1},
}


def mock_transactions(account_id: str, count: int = 10) -> list:
    base_date = date.today()
    return [
        {
            "id":        f"TXN{account_id[-3:]}{i:04d}",
            "date":      str(base_date - timedelta(days=i * 3)),
            "type":      ["BUY", "SELL", "DIVIDEND", "DEPOSIT"][i % 4],
            "amount":    round(1000 + (i * 137.42) % 5000, 2),
            "balance":   round(ACCOUNT_DATA.get(account_id, {}).get("value", 0) - i * 50, 2),
        }
        for i in range(count)
    ]


# ── Endpoints ─────────────────────────────────────────────────────────────────

@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "domain-api", "timestamp": int(time.time())}


@app.get("/api/profile")
async def get_profile(request: Request):
    ctx = get_user_context(request)
    return {
        "user_id":      ctx["user_id"],
        "email":        ctx["email"],
        "tier":         ctx["tier"],
        "account_count":len(ctx["accounts"]),
        "gateway":      ctx["gateway"],
        "timestamp":    int(time.time()),
    }


@app.get("/api/accounts")
async def get_accounts(request: Request):
    ctx = get_user_context(request)
    details = [
        ACCOUNT_DATA[aid]
        for aid in ctx["accounts"]
        if aid in ACCOUNT_DATA
    ]
    total_value = sum(a["value"] for a in details)
    return {
        "user_id":    ctx["user_id"],
        "accounts":   details,
        "total_value":total_value,
    }


@app.get("/api/accounts/{account_id}")
async def get_account_detail(account_id: str, request: Request):
    ctx = get_user_context(request)
    # APIM + OPA already verified account_id is in the user's claims.
    # This is a defence-in-depth check only.
    if account_id not in ctx["accounts"]:
        raise HTTPException(status_code=403, detail="Account not in claims")
    account = ACCOUNT_DATA.get(account_id)
    if not account:
        raise HTTPException(status_code=404, detail="Account not found")
    return account


@app.post("/api/accounts/{account_id}/transfer")
async def initiate_transfer(account_id: str, request: Request):
    ctx = get_user_context(request)
    if account_id not in ctx["accounts"]:
        raise HTTPException(status_code=403, detail="Account not in claims")
    body = await request.json()
    return {
        "transfer_id": f"TRF{int(time.time())}",
        "from_account": account_id,
        "to_account":   body.get("to_account"),
        "amount":       body.get("amount"),
        "status":       "PENDING",
        "initiated_by": ctx["user_id"],
    }


@app.get("/api/reports/summary")
async def report_summary(request: Request):
    ctx = get_user_context(request)
    details = [ACCOUNT_DATA[aid] for aid in ctx["accounts"] if aid in ACCOUNT_DATA]
    total_value = sum(a["value"] for a in details)
    avg_return  = sum(a["ytd_return"] for a in details) / len(details) if details else 0
    return {
        "user_id":       ctx["user_id"],
        "tier":          ctx["tier"],
        "total_value":   total_value,
        "avg_ytd_return":round(avg_return, 2),
        "account_count": len(details),
        "as_of":         str(date.today()),
    }


@app.get("/api/reports/performance")
async def report_performance(request: Request):
    ctx = get_user_context(request)
    return {
        "user_id":   ctx["user_id"],
        "period":    "YTD",
        "accounts":  [
            {"account_id": aid, "ytd_return": ACCOUNT_DATA[aid]["ytd_return"]}
            for aid in ctx["accounts"] if aid in ACCOUNT_DATA
        ],
    }


@app.get("/api/transactions/{account_id}")
async def get_transactions(account_id: str, request: Request):
    ctx = get_user_context(request)
    if account_id not in ctx["accounts"]:
        raise HTTPException(status_code=403, detail="Account not in claims")
    return {
        "account_id":   account_id,
        "transactions": mock_transactions(account_id),
    }


@app.get("/api/admin/users")
async def admin_list_users(request: Request):
    ctx = get_user_context(request)
    # Extra defence-in-depth: verify admin tier even though OPA already did
    if ctx["tier"] != "admin":
        raise HTTPException(status_code=403, detail="Admin tier required")
    return {
        "users": ["abc.user1", "abc.user2", "abc.user3", "abc.admin"],
        "requested_by": ctx["user_id"],
    }


@app.get("/api/admin/audit")
async def admin_audit(request: Request):
    ctx = get_user_context(request)
    if ctx["tier"] != "admin":
        raise HTTPException(status_code=403, detail="Admin tier required")
    return {
        "audit_log": [
            {"timestamp": int(time.time()) - i * 60, "event": "LOGIN",  "user": f"dss.user{i % 3 + 1}"}
            for i in range(10)
        ],
        "requested_by": ctx["user_id"],
    }
