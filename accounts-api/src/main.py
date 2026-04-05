"""
Accounts API — ABC Auth Demo
=============================
Returns the list of account IDs a ABC user is authorised to access.
In production this wraps the real Accounts domain service / database.

APIM calls this during every API request to build the AuthZ JWT claims.
The accounts list is embedded in the short-lived AuthZ JWT so downstream
domain services can perform account-level access control without round-trips.

Endpoints:
  GET /accounts/{user_id}      — accounts for a single user
  GET /accounts                — all accounts (admin use)
  GET /health                  — liveness probe
"""

import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="ABC Accounts API", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

# ── Mock account data ─────────────────────────────────────────────────────────
# Represents: which account IDs belong to which ABC user.
# In production this is a DB query against the Accounts service.
#
# Account ID format: ACC + 6-digit number
# Account types:  IRA (retirement), BROK (brokerage), 401K, HSA
MOCK_ACCOUNTS: dict[str, list[dict]] = {
    "abc.user1": [
        {"id": "ACC001001", "type": "IRA",  "name": "Traditional IRA",     "balance": 142500.00},
        {"id": "ACC001002", "type": "BROK", "name": "Brokerage Account",    "balance": 38200.50},
        {"id": "ACC001003", "type": "401K", "name": "401(k) Employer Plan", "balance": 287600.75},
    ],
    "abc.user2": [
        {"id": "ACC002001", "type": "IRA",  "name": "Roth IRA",             "balance": 95300.00},
        {"id": "ACC002002", "type": "HSA",  "name": "Health Savings Account","balance": 4200.00},
    ],
    "abc.user3": [
        {"id": "ACC003001", "type": "BROK", "name": "Joint Brokerage",      "balance": 512000.00},
        {"id": "ACC003002", "type": "401K", "name": "ABC 401(k) Plan",     "balance": 1250000.00},
        {"id": "ACC003003", "type": "IRA",  "name": "Rollover IRA",         "balance": 320000.00},
    ],
    "abc.admin": [
        {"id": "ACC001001", "type": "IRA",  "name": "Traditional IRA",     "balance": 142500.00},
        {"id": "ACC001002", "type": "BROK", "name": "Brokerage Account",    "balance": 38200.50},
        {"id": "ACC002001", "type": "IRA",  "name": "Roth IRA",             "balance": 95300.00},
        {"id": "ACC003001", "type": "BROK", "name": "Joint Brokerage",      "balance": 512000.00},
    ],
}


@app.get("/accounts/{user_id}")
async def get_user_accounts(user_id: str):
    """Return account IDs and metadata for a user. Called by APIM to build AuthZ claims."""
    data = MOCK_ACCOUNTS.get(user_id)
    if data is None:
        # Return empty set rather than 404 — unknown user has no accounts
        return {"user_id": user_id, "accounts": [], "details": []}
    account_ids = [a["id"] for a in data]
    return {"user_id": user_id, "accounts": account_ids, "details": data}


@app.get("/accounts")
async def list_all_accounts():
    """List all users and their account IDs. Admin / audit use only."""
    return {
        uid: [a["id"] for a in accounts]
        for uid, accounts in MOCK_ACCOUNTS.items()
    }


@app.get("/health")
async def health():
    return {"status": "ok", "service": "accounts-api"}
