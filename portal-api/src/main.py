"""
Portal API — ABC Wealth Portal Backend
========================================
Brand-new FastAPI backend for the ABC Wealth Portal React application.
Sits behind the APIM enforcement layer (JWT validate, OPA, rate-limit, header
injection).  Contains ZERO authentication logic — it trusts the enriched
headers APIM injects on every request.

Headers received on every authenticated request:
  x-user-id            User login name (Keycloak sub)
  x-user-email         User email address
  x-user-tier          basic | premium | admin
  x-accounts           JSON array of account IDs the user owns
  x-authz-token        Short-lived AuthZ JWT (15-min TTL, signed by APIM)
  x-gateway            "apim-sim" | "apim-gateway"

Endpoints:
  GET  /portal-api/health
  GET  /portal-api/me                           user profile + tier
  GET  /portal-api/dashboard                    portfolio summary
  GET  /portal-api/accounts                     account list + balances
  GET  /portal-api/accounts/{id}                single account detail
  GET  /portal-api/accounts/{id}/transactions   transaction history (premium+)
  POST /portal-api/accounts/{id}/transfer       fund transfer (premium+)
  GET  /portal-api/reports/summary              portfolio report (premium+)
  GET  /portal-api/reports/performance          chart data (premium+)
  GET  /portal-api/admin/users                  all users (admin only)
  GET  /portal-api/admin/audit                  audit event log (admin only)
"""

import json
import time
from datetime import date, datetime, timedelta
from typing import Optional

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="ABC Portal API", version="1.0.0")
app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"]
)


# ── User context helper ───────────────────────────────────────────────────────

def get_ctx(request: Request) -> dict:
    """Extract the enriched identity headers APIM injected. No auth logic here."""
    accounts_raw = request.headers.get("x-accounts", "[]")
    try:
        accounts = json.loads(accounts_raw)
    except Exception:
        accounts = []
    return {
        "user_id": request.headers.get("x-user-id", "unknown"),
        "email":   request.headers.get("x-user-email", ""),
        "tier":    request.headers.get("x-user-tier", "basic"),
        "accounts": accounts,
        "gateway": request.headers.get("x-gateway", "unknown"),
    }


def require_tier(ctx: dict, *allowed: str) -> None:
    """Raise 403 if the user's tier is not in the allowed set."""
    if ctx["tier"] not in allowed:
        raise HTTPException(
            status_code=403,
            detail=f"This feature requires tier: {' or '.join(allowed)}. "
                   f"Your tier: {ctx['tier']}",
        )


# ── Mock data ─────────────────────────────────────────────────────────────────

DISPLAY_NAMES = {
    "abc.user1": "Alex Chen",
    "abc.user2": "Jordan Rivera",
    "abc.user3": "Morgan Patel",
    "abc.admin": "Admin User",
}

ACCOUNTS_DB = {
    "ACC001001": {
        "id": "ACC001001", "type": "IRA",  "name": "Traditional IRA",
        "institution": "ABC Retirement Services",
        "value": 142500.00, "cost_basis": 115000.00, "ytd_return": 8.4,
        "status": "ACTIVE", "opened": "2019-03-15",
    },
    "ACC001002": {
        "id": "ACC001002", "type": "BROK", "name": "Brokerage Account",
        "institution": "ABC Investments",
        "value": 38200.50, "cost_basis": 31500.00, "ytd_return": 12.1,
        "status": "ACTIVE", "opened": "2020-07-22",
    },
    "ACC001003": {
        "id": "ACC001003", "type": "401K", "name": "401(k) Employer Plan",
        "institution": "ABC Retirement Services",
        "value": 287600.75, "cost_basis": 245000.00, "ytd_return": 9.7,
        "status": "ACTIVE", "opened": "2018-01-10",
    },
    "ACC002001": {
        "id": "ACC002001", "type": "IRA",  "name": "Roth IRA",
        "institution": "ABC Retirement Services",
        "value": 95300.00, "cost_basis": 80000.00, "ytd_return": 7.2,
        "status": "ACTIVE", "opened": "2021-01-05",
    },
    "ACC002002": {
        "id": "ACC002002", "type": "HSA",  "name": "Health Savings Account",
        "institution": "ABC Health Finance",
        "value": 4200.00, "cost_basis": 4000.00, "ytd_return": 3.1,
        "status": "ACTIVE", "opened": "2022-04-01",
    },
    "ACC003001": {
        "id": "ACC003001", "type": "BROK", "name": "Joint Brokerage",
        "institution": "ABC Investments",
        "value": 512000.00, "cost_basis": 398000.00, "ytd_return": 15.3,
        "status": "ACTIVE", "opened": "2017-09-30",
    },
    "ACC003002": {
        "id": "ACC003002", "type": "401K", "name": "ABC 401(k) Plan",
        "institution": "ABC Retirement Services",
        "value": 1250000.00, "cost_basis": 980000.00, "ytd_return": 10.8,
        "status": "ACTIVE", "opened": "2010-06-15",
    },
    "ACC003003": {
        "id": "ACC003003", "type": "IRA",  "name": "Rollover IRA",
        "institution": "ABC Retirement Services",
        "value": 320000.00, "cost_basis": 265000.00, "ytd_return": 9.1,
        "status": "ACTIVE", "opened": "2015-11-20",
    },
}

# Descriptive labels for account types
ACCOUNT_TYPE_LABELS = {
    "IRA":  "IRA / Retirement",
    "BROK": "Brokerage",
    "401K": "401(k)",
    "HSA":  "Health Savings",
}

ADMIN_USERS = [
    {
        "user_id": "abc.user1", "display_name": "Alex Chen",
        "tier": "basic", "account_count": 3, "status": "ACTIVE",
        "last_login": "2026-04-05T09:23:11Z",
    },
    {
        "user_id": "abc.user2", "display_name": "Jordan Rivera",
        "tier": "premium", "account_count": 2, "status": "ACTIVE",
        "last_login": "2026-04-04T14:55:33Z",
    },
    {
        "user_id": "abc.user3", "display_name": "Morgan Patel",
        "tier": "premium", "account_count": 3, "status": "ACTIVE",
        "last_login": "2026-04-05T07:12:05Z",
    },
    {
        "user_id": "abc.admin", "display_name": "Admin User",
        "tier": "admin", "account_count": 4, "status": "ACTIVE",
        "last_login": "2026-04-05T11:00:00Z",
    },
]

AUDIT_EVENTS = [
    {"event_id": "EVT001", "timestamp": "2026-04-05T11:00:12Z", "user_id": "abc.admin",  "action": "LOGIN",           "resource": "portal",    "result": "SUCCESS", "ip": "10.0.0.1"},
    {"event_id": "EVT002", "timestamp": "2026-04-05T09:23:11Z", "user_id": "abc.user1",  "action": "LOGIN",           "resource": "portal",    "result": "SUCCESS", "ip": "10.0.0.44"},
    {"event_id": "EVT003", "timestamp": "2026-04-05T09:25:42Z", "user_id": "abc.user1",  "action": "VIEW_ACCOUNT",    "resource": "ACC001001", "result": "SUCCESS", "ip": "10.0.0.44"},
    {"event_id": "EVT004", "timestamp": "2026-04-05T09:26:18Z", "user_id": "abc.user1",  "action": "VIEW_TRANSACTIONS","resource": "ACC001001", "result": "SUCCESS", "ip": "10.0.0.44"},
    {"event_id": "EVT005", "timestamp": "2026-04-04T14:55:33Z", "user_id": "abc.user2",  "action": "LOGIN",           "resource": "portal",    "result": "SUCCESS", "ip": "10.0.0.88"},
    {"event_id": "EVT006", "timestamp": "2026-04-04T14:57:01Z", "user_id": "abc.user2",  "action": "TRANSFER",        "resource": "ACC002001", "result": "SUCCESS", "ip": "10.0.0.88"},
    {"event_id": "EVT007", "timestamp": "2026-04-04T15:01:22Z", "user_id": "abc.user2",  "action": "VIEW_REPORTS",    "resource": "portal",    "result": "SUCCESS", "ip": "10.0.0.88"},
    {"event_id": "EVT008", "timestamp": "2026-04-03T08:15:00Z", "user_id": "abc.user1",  "action": "TRANSFER_ATTEMPT","resource": "ACC002001", "result": "DENIED",  "ip": "10.0.0.44"},
    {"event_id": "EVT009", "timestamp": "2026-04-05T07:12:05Z", "user_id": "abc.user3",  "action": "LOGIN",           "resource": "portal",    "result": "SUCCESS", "ip": "10.0.0.22"},
    {"event_id": "EVT010", "timestamp": "2026-04-05T07:14:30Z", "user_id": "abc.user3",  "action": "VIEW_ACCOUNT",    "resource": "ACC003001", "result": "SUCCESS", "ip": "10.0.0.22"},
    {"event_id": "EVT011", "timestamp": "2026-04-05T07:18:55Z", "user_id": "abc.user3",  "action": "VIEW_REPORTS",    "resource": "portal",    "result": "SUCCESS", "ip": "10.0.0.22"},
    {"event_id": "EVT012", "timestamp": "2026-04-03T10:42:00Z", "user_id": "abc.user1",  "action": "VIEW_ACCOUNT",    "resource": "ACC001002", "result": "SUCCESS", "ip": "10.0.0.44"},
]

TX_TYPES = ["BUY", "SELL", "DIVIDEND", "DEPOSIT", "WITHDRAWAL"]
TICKERS  = ["AAPL", "MSFT", "AMZN", "SPY", "QQQ", "VTI", "BND", "Cash"]


def _make_transactions(account_id: str, count: int = 20) -> list:
    base_date = date.today()
    base_val  = ACCOUNTS_DB.get(account_id, {}).get("value", 10000.0)
    running   = base_val
    rows = []
    for i in range(count):
        tx_type  = TX_TYPES[i % len(TX_TYPES)]
        ticker   = TICKERS[i % len(TICKERS)]
        shares   = round(1 + (i * 3.7) % 50, 2)
        price    = round(50 + (i * 23.7) % 500, 2)
        amount   = round(shares * price, 2)
        if tx_type in ("SELL", "WITHDRAWAL"):
            running -= amount * 0.015
        elif tx_type == "DIVIDEND":
            running += amount * 0.003
        else:
            running += amount * 0.008
        rows.append({
            "id":          f"TXN{account_id[-3:]}{i:04d}",
            "date":        str(base_date - timedelta(days=i * 4)),
            "type":        tx_type,
            "description": f"{tx_type} {ticker}" if tx_type not in ("DEPOSIT", "WITHDRAWAL") else tx_type,
            "shares":      shares if tx_type not in ("DEPOSIT", "WITHDRAWAL", "DIVIDEND") else None,
            "price":       price  if tx_type not in ("DEPOSIT", "WITHDRAWAL", "DIVIDEND") else None,
            "amount":      amount,
            "balance":     round(running, 2),
            "status":      "SETTLED",
        })
    return rows


def _make_monthly_perf(account_ids: list, months: int = 12) -> list:
    """Generate synthetic 12-month performance data points for the given accounts."""
    total = sum(ACCOUNTS_DB.get(a, {}).get("value", 0) for a in account_ids)
    if not total:
        return []
    start = total * 0.905  # approximately 10% growth over 12 months
    v     = start
    points = []
    base  = date.today().replace(day=1)
    for i in range(months, -1, -1):
        d = base - timedelta(days=i * 30)
        # deterministic pseudo-random growth using date hash
        monthly_rate = 0.006 + (hash(d.isoformat()) % 200) / 80000.0
        v *= (1 + monthly_rate)
        points.append({
            "month":      d.strftime("%b %Y"),
            "value":      round(v, 2),
            "return_pct": round((v / start - 1) * 100, 2),
        })
    return points


# ── Endpoints ─────────────────────────────────────────────────────────────────

@app.get("/portal-api/health")
async def health():
    return {"status": "ok", "service": "portal-api", "timestamp": int(time.time())}


@app.get("/portal-api/me")
async def get_me(request: Request):
    ctx = get_ctx(request)
    return {
        "user_id":      ctx["user_id"],
        "display_name": DISPLAY_NAMES.get(ctx["user_id"], ctx["user_id"]),
        "email":        ctx["email"],
        "tier":         ctx["tier"],
        "account_count":len(ctx["accounts"]),
        "gateway":      ctx["gateway"],
        "timestamp":    int(time.time()),
    }


@app.get("/portal-api/dashboard")
async def get_dashboard(request: Request):
    ctx      = get_ctx(request)
    accounts = [ACCOUNTS_DB[a] for a in ctx["accounts"] if a in ACCOUNTS_DB]

    total_value = sum(a["value"]      for a in accounts)
    total_cost  = sum(a["cost_basis"] for a in accounts)
    total_gain  = total_value - total_cost
    gain_pct    = (total_gain / total_cost * 100) if total_cost else 0.0

    # Weighted average YTD return
    ytd_pct = (
        sum(a["ytd_return"] * a["value"] for a in accounts) / total_value
        if total_value else 0.0
    )

    # Breakdown by account type
    type_map: dict[str, float] = {}
    for a in accounts:
        type_map.setdefault(a["type"], 0.0)
        type_map[a["type"]] += a["value"]

    breakdown = [
        {
            "type":  t,
            "label": ACCOUNT_TYPE_LABELS.get(t, t),
            "value": round(v, 2),
            "pct":   round(v / total_value * 100, 1) if total_value else 0.0,
        }
        for t, v in type_map.items()
    ]

    return {
        "user_id":        ctx["user_id"],
        "display_name":   DISPLAY_NAMES.get(ctx["user_id"], ctx["user_id"]),
        "tier":           ctx["tier"],
        "total_value":    round(total_value, 2),
        "total_gain":     round(total_gain, 2),
        "total_gain_pct": round(gain_pct, 2),
        "ytd_return_pct": round(ytd_pct, 2),
        "account_count":  len(accounts),
        "breakdown":      breakdown,
    }


@app.get("/portal-api/accounts")
async def list_accounts(request: Request):
    ctx      = get_ctx(request)
    accounts = [ACCOUNTS_DB[a] for a in ctx["accounts"] if a in ACCOUNTS_DB]
    enriched = []
    for a in accounts:
        gain     = a["value"] - a["cost_basis"]
        gain_pct = (gain / a["cost_basis"] * 100) if a["cost_basis"] else 0.0
        enriched.append({
            **a,
            "gain":     round(gain, 2),
            "gain_pct": round(gain_pct, 2),
        })
    total_value = sum(a["value"] for a in accounts)
    return {
        "accounts":    enriched,
        "total_value": round(total_value, 2),
        "count":       len(enriched),
    }


@app.get("/portal-api/accounts/{account_id}")
async def get_account(account_id: str, request: Request):
    ctx = get_ctx(request)
    # OPA + APIM have already enforced this — defence-in-depth only
    if account_id not in ctx["accounts"]:
        raise HTTPException(status_code=403, detail="Account not in your claims")
    if account_id not in ACCOUNTS_DB:
        raise HTTPException(status_code=404, detail="Account not found")
    a    = ACCOUNTS_DB[account_id]
    gain = a["value"] - a["cost_basis"]
    return {
        **a,
        "gain":         round(gain, 2),
        "gain_pct":     round((gain / a["cost_basis"] * 100) if a["cost_basis"] else 0.0, 2),
        "transactions": _make_transactions(account_id),
    }


@app.get("/portal-api/accounts/{account_id}/transactions")
async def get_transactions(account_id: str, request: Request):
    ctx = get_ctx(request)
    require_tier(ctx, "premium", "admin")
    if account_id not in ctx["accounts"]:
        raise HTTPException(status_code=403, detail="Account not in your claims")
    return {
        "account_id":   account_id,
        "transactions": _make_transactions(account_id, 30),
    }


class TransferRequest(BaseModel):
    to_account: str
    amount:     float
    note:       Optional[str] = None


@app.post("/portal-api/accounts/{account_id}/transfer")
async def transfer(account_id: str, body: TransferRequest, request: Request):
    ctx = get_ctx(request)
    require_tier(ctx, "premium", "admin")
    if account_id not in ctx["accounts"]:
        raise HTTPException(status_code=403, detail="Source account not in your claims")
    if body.amount <= 0:
        raise HTTPException(status_code=422, detail="Amount must be greater than zero")
    return {
        "transfer_id":           f"TRF{int(time.time())}",
        "from_account":          account_id,
        "to_account":            body.to_account,
        "amount":                body.amount,
        "note":                  body.note,
        "status":                "PENDING",
        "estimated_settlement":  str(date.today() + timedelta(days=2)),
        "submitted_at":          datetime.utcnow().isoformat() + "Z",
    }


@app.get("/portal-api/reports/summary")
async def reports_summary(request: Request):
    ctx      = get_ctx(request)
    require_tier(ctx, "premium", "admin")
    accounts = [ACCOUNTS_DB[a] for a in ctx["accounts"] if a in ACCOUNTS_DB]

    total_value = sum(a["value"]      for a in accounts)
    total_cost  = sum(a["cost_basis"] for a in accounts)
    ytd_pct     = (
        sum(a["ytd_return"] * a["value"] for a in accounts) / total_value
        if total_value else 0.0
    )

    return {
        "report_date":    str(date.today()),
        "total_value":    round(total_value, 2),
        "total_cost":     round(total_cost, 2),
        "total_gain":     round(total_value - total_cost, 2),
        "total_gain_pct": round((total_value - total_cost) / total_cost * 100, 2) if total_cost else 0.0,
        "ytd_return_pct": round(ytd_pct, 2),
        "accounts": [
            {
                "id":       a["id"],
                "name":     a["name"],
                "type":     a["type"],
                "value":    a["value"],
                "cost":     a["cost_basis"],
                "gain":     round(a["value"] - a["cost_basis"], 2),
                "gain_pct": round((a["value"] - a["cost_basis"]) / a["cost_basis"] * 100, 2)
                            if a["cost_basis"] else 0.0,
                "ytd_return": a["ytd_return"],
            }
            for a in accounts
        ],
    }


@app.get("/portal-api/reports/performance")
async def reports_performance(request: Request):
    ctx = get_ctx(request)
    require_tier(ctx, "premium", "admin")
    return {
        "account_ids": ctx["accounts"],
        "period":      "1Y",
        "data_points": _make_monthly_perf(ctx["accounts"]),
    }


@app.get("/portal-api/admin/users")
async def admin_users(request: Request):
    ctx = get_ctx(request)
    require_tier(ctx, "admin")
    return {"users": ADMIN_USERS, "total": len(ADMIN_USERS)}


@app.get("/portal-api/admin/audit")
async def admin_audit(request: Request):
    ctx = get_ctx(request)
    require_tier(ctx, "admin")
    return {"events": list(reversed(AUDIT_EVENTS)), "total": len(AUDIT_EVENTS)}
