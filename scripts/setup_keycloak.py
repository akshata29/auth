"""
Keycloak Setup Script — ABC Auth Demo
=======================================
Configures two Keycloak realms via the Admin REST API:

  webseal-sim  (simulates Webseal / MyABCSSO on-prem IDP)
    - abc.user1  (basic tier,   3 accounts)
    - abc.user2  (premium tier, 2 accounts)
    - abc.user3  (premium tier, 3 accounts)
    - abc.admin  (admin tier,   all accounts)
    - Client: keycloak-abc-sp  (used by abc-realm to federate)

  abc-realm  (Service Provider layer — brokers between APIM and Webseal)
    - Identity Provider: webseal-oidc  (points to webseal-sim realm)
    - Client: oauth2-proxy              (used by oauth2-proxy for OIDC Auth Code)
    - Protocol mappers: user_tier, accounts (pass-through from Webseal claims)

Run:  python setup_keycloak.py
Requires:  pip install requests
"""

import sys
import time
import os
import secrets

import requests


# ── Config ────────────────────────────────────────────────────────────────────
KC_URL        = os.getenv("KC_URL",            "http://abc-keycloak:8080/auth")
ADMIN_USER    = os.getenv("KC_ADMIN",          "admin")
ADMIN_PASS    = os.getenv("KC_ADMIN_PASSWORD", "changeme_keycloak_admin")
PROXY_SECRET  = os.getenv("OAUTH2_PROXY_SECRET", secrets.token_hex(20))

# External-facing hostname for browser redirects and token issuer claims.
# Keycloak issues tokens with iss = KC_HOSTNAME_URL (the public URL), so
# the IDP's authorizationUrl, logoutUrl and issuer must also use the public URL.
# Server-side calls (tokenUrl, jwksUrl, userInfoUrl) keep the internal Docker URL.
EXTERNAL_HOST   = os.getenv("EXTERNAL_HOST",   "http://abc.authstack.local")
KC_PUBLIC_URL   = f"{EXTERNAL_HOST}/auth"  # = http://abc.authstack.local/auth


# ── Helpers ───────────────────────────────────────────────────────────────────

def wait_for_keycloak(retries: int = 40, delay: float = 5.0):
    """Poll until Keycloak's health endpoint returns UP."""
    url = f"{KC_URL}/health/ready"
    for i in range(retries):
        try:
            r = requests.get(url, timeout=3)
            if r.status_code == 200 and r.json().get("status") == "UP":
                print(f"[OK] Keycloak ready after {i * delay:.0f}s")
                return
        except Exception:
            pass
        print(f"[..] Waiting for Keycloak ({i + 1}/{retries})...")
        time.sleep(delay)
    sys.exit("[FAIL] Keycloak did not become ready in time.")


def get_admin_token() -> str:
    resp = requests.post(
        f"{KC_URL}/realms/master/protocol/openid-connect/token",
        data={
            "grant_type": "password",
            "client_id":  "admin-cli",
            "username":   ADMIN_USER,
            "password":   ADMIN_PASS,
        },
    )
    resp.raise_for_status()
    return resp.json()["access_token"]


def api(method: str, path: str, token: str, **kwargs) -> requests.Response:
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    url = f"{KC_URL}/admin{path}"
    resp = requests.request(method, url, headers=headers, **kwargs)
    return resp


# ── Realm creation helpers ────────────────────────────────────────────────────

def realm_exists(realm: str, token: str) -> bool:
    r = api("GET", f"/realms/{realm}", token)
    return r.status_code == 200


def create_realm(realm: str, display_name: str, token: str):
    if realm_exists(realm, token):
        print(f"  [skip] Realm '{realm}' already exists")
        return
    payload = {
        "realm":        realm,
        "displayName":  display_name,
        "enabled":      True,
        "accessTokenLifespan": 120,   # 2-min tokens (shows auto-refresh in BFF demo)
        "ssoSessionMaxLifespan": 28800,
    }
    r = api("POST", "/realms", token, json=payload)
    r.raise_for_status()
    print(f"  [OK]  Realm '{realm}' created")


def create_user(realm: str, username: str, password: str,
                email: str, user_tier: str, token: str):
    # Check if user already exists
    r = api("GET", f"/realms/{realm}/users?username={username}", token)
    if r.status_code == 200 and r.json():
        print(f"  [skip] User '{username}' already exists in '{realm}'")
        return
    payload = {
        "username":  username,
        "email":     email,
        "enabled":   True,
        "credentials": [{"type": "password", "value": password, "temporary": False}],
        "attributes": {"user_tier": [user_tier]},
    }
    r = api("POST", f"/realms/{realm}/users", token, json=payload)
    r.raise_for_status()
    print(f"  [OK]  User '{username}' created in '{realm}' (tier={user_tier})")


def create_client(realm: str, client_id: str, secret: str,
                  redirect_uris: list, token: str) -> str:
    # Return existing secret if client exists, but update redirectUris if needed
    r = api("GET", f"/realms/{realm}/clients?clientId={client_id}", token)
    if r.status_code == 200 and r.json():
        client_data = r.json()[0]
        cid = client_data["id"]
        r2 = api("GET", f"/realms/{realm}/clients/{cid}/client-secret", token)
        existing_secret = r2.json().get("value", secret) if r2.status_code == 200 else secret
        existing_uris = set(client_data.get("redirectUris", []))
        new_uris = set(redirect_uris)
        if not new_uris.issubset(existing_uris):
            updated = client_data.copy()
            updated["redirectUris"] = list(existing_uris | new_uris)
            api("PUT", f"/realms/{realm}/clients/{cid}", token, json=updated)
            print(f"  [upd] Client '{client_id}' redirect URIs updated in '{realm}'")
        else:
            print(f"  [skip] Client '{client_id}' already exists in '{realm}'")
        return existing_secret

    payload = {
        "clientId":            client_id,
        "secret":              secret,
        "enabled":             True,
        "protocol":            "openid-connect",
        "publicClient":        False,
        "standardFlowEnabled": True,
        "directAccessGrantsEnabled": True,
        "redirectUris":        redirect_uris,
        "webOrigins":          ["+"],
    }
    r = api("POST", f"/realms/{realm}/clients", token, json=payload)
    r.raise_for_status()
    print(f"  [OK]  Client '{client_id}' created in '{realm}'")
    return secret


def add_protocol_mapper(realm: str, client_id: str,
                        attribute: str, claim: str, token: str):
    """Add a user-attribute → JWT claim protocol mapper."""
    r = api("GET", f"/realms/{realm}/clients?clientId={client_id}", token)
    r.raise_for_status()
    cid = r.json()[0]["id"]

    # Check if mapper already exists
    r2 = api("GET", f"/realms/{realm}/clients/{cid}/protocol-mappers/models", token)
    existing = [m["name"] for m in (r2.json() if r2.status_code == 200 else [])]
    if attribute in existing:
        print(f"  [skip] Mapper '{attribute}' already on client '{client_id}'")
        return

    payload = {
        "name":           attribute,
        "protocol":       "openid-connect",
        "protocolMapper": "oidc-usermodel-attribute-mapper",
        "config": {
            "user.attribute":    attribute,
            "claim.name":        claim,
            "jsonType.label":    "String",
            "access.token.claim":"true",
            "id.token.claim":    "true",
            "userinfo.token.claim":"true",
        },
    }
    r = api("POST", f"/realms/{realm}/clients/{cid}/protocol-mappers/models", token, json=payload)
    r.raise_for_status()
    print(f"  [OK]  Mapper '{attribute}' -> '{claim}' added to '{client_id}'")


def add_identity_provider(target_realm: str, alias: str,
                           issuer_url: str, client_id: str,
                           client_secret: str, token: str):
    """Add an OIDC Identity Provider to a realm (Webseal federation)."""
    r = api("GET", f"/realms/{target_realm}/identity-provider/instances/{alias}", token)
    if r.status_code == 200:
        print(f"  [skip] IDP '{alias}' already exists in '{target_realm}'")
        return

    # issuer_url   = internal Docker URL (http://abc-keycloak:8080/auth/realms/webseal-sim)
    # public_issuer = external public URL  (http://abc.authstack.local/auth/realms/webseal-sim)
    # Browser-facing fields (authorizationUrl, logoutUrl) and the issuer claim validation
    # must use the public URL because KC_HOSTNAME_URL stamps that into issued tokens.
    # Server-side calls (tokenUrl, jwksUrl, userInfoUrl) use the internal Docker URL.
    public_issuer = issuer_url.replace(KC_URL, KC_PUBLIC_URL)

    payload = {
        "alias":           alias,
        "displayName":     "Webseal / MyABCSSO",
        "providerId":      "oidc",
        "enabled":         True,
        "trustEmail":      True,
        "firstBrokerLoginFlowAlias": "first broker login",
        "config": {
            "authorizationUrl":  f"{public_issuer}/protocol/openid-connect/auth",
            "tokenUrl":          f"{issuer_url}/protocol/openid-connect/token",
            "userInfoUrl":       f"{issuer_url}/protocol/openid-connect/userinfo",
            "jwksUrl":           f"{issuer_url}/protocol/openid-connect/certs",
            "logoutUrl":         f"{public_issuer}/protocol/openid-connect/logout",
            "issuer":            public_issuer,
            "clientId":          client_id,
            "clientSecret":      client_secret,
            "defaultScope":      "openid email profile",
            "validateSignature": "false",
            "useJwksUrl":        "true",
            # FORCE: re-sync user attributes on every login (not just first broker login)
            "syncMode":          "FORCE",
        },
    }
    r = api("POST", f"/realms/{target_realm}/identity-provider/instances", token, json=payload)
    r.raise_for_status()
    print(f"  [OK]  IDP '{alias}' added to '{target_realm}'")


def add_idp_attribute_mapper(target_realm: str, idp_alias: str,
                              claim: str, attribute: str, token: str):
    """Map a claim from the upstream IDP token to a Keycloak user attribute."""
    r = api("GET",
            f"/realms/{target_realm}/identity-provider/instances/{idp_alias}/mappers",
            token)
    existing = {m["name"]: m for m in (r.json() if r.status_code == 200 else [])}
    name = f"map-{claim}"
    if name in existing:
        # Update syncMode to FORCE if needed
        m = existing[name]
        if m.get("config", {}).get("syncMode") == "FORCE":
            print(f"  [skip] IDP mapper '{name}' already exists with FORCE sync")
            return
        mid = m["id"]
        m.setdefault("config", {})["syncMode"] = "FORCE"
        r2 = api("PUT",
                 f"/realms/{target_realm}/identity-provider/instances/{idp_alias}/mappers/{mid}",
                 token, json=m)
        r2.raise_for_status()
        print(f"  [upd] IDP mapper '{name}' -> syncMode=FORCE")
        return

    payload = {
        "name":            name,
        "identityProviderMapper": "oidc-user-attribute-idp-mapper",
        "identityProviderAlias": idp_alias,
        "config": {
            "claim":     claim,
            "attribute": attribute,
            # FORCE: always update the local attribute from the upstream claim
            "syncMode":  "FORCE",
        },
    }
    r = api("POST",
            f"/realms/{target_realm}/identity-provider/instances/{idp_alias}/mappers",
            token, json=payload)
    r.raise_for_status()
    print(f"  [OK]  IDP attribute mapper '{claim}' -> '{attribute}'")


def enable_unmanaged_attributes(realm: str, token: str):
    """Allow arbitrary user attributes (e.g. user_tier) in the realm's User Profile.

    Keycloak 24+ enables the Declarative User Profile feature by default and blocks
    any attribute not explicitly listed in the profile schema.  Setting
    unmanagedAttributePolicy=ENABLED restores the legacy permissive behaviour, which
    is the correct setting for a demo that relies on custom IDP-mapped attributes.
    """
    r = api("GET", f"/realms/{realm}/users/profile", token)
    r.raise_for_status()
    profile = r.json()
    if profile.get("unmanagedAttributePolicy") == "ENABLED":
        print(f"  [skip] unmanagedAttributePolicy already ENABLED in '{realm}'")
        return
    profile["unmanagedAttributePolicy"] = "ENABLED"
    r2 = api("PUT", f"/realms/{realm}/users/profile", token, json=profile)
    r2.raise_for_status()
    print(f"  [OK]  unmanagedAttributePolicy=ENABLED in '{realm}'")


def set_login_theme(realm: str, theme: str, token: str):
    """Set the login page theme for a realm (idempotent)."""
    r = api("GET", f"/realms/{realm}", token)
    r.raise_for_status()
    realm_data = r.json()
    if realm_data.get("loginTheme") == theme:
        print(f"  [skip] loginTheme already '{theme}' in '{realm}'")
        return
    realm_data["loginTheme"] = theme
    r2 = api("PUT", f"/realms/{realm}", token, json=realm_data)
    r2.raise_for_status()
    print(f"  [OK]  loginTheme='{theme}' set in '{realm}'")


def set_default_idp(realm: str, idp_alias: str, token: str):
    """Configure the Identity Provider Redirector in the browser flow to auto-redirect.

    Keycloak's realm attribute 'defaultProvider' is NOT sufficient for auto-redirect.
    The correct mechanism is to set an authenticatorConfig on the 'identity-provider-redirector'
    execution inside the browser authentication flow.
    """
    # Get browser flow executions
    r = api("GET", f"/realms/{realm}/authentication/flows/browser/executions", token)
    r.raise_for_status()
    execs = r.json()

    redirector = next(
        (e for e in execs if e.get("providerId") == "identity-provider-redirector"),
        None,
    )
    if not redirector:
        print(f"  [WARN] identity-provider-redirector not found in browser flow of '{realm}'")
        return

    exec_id = redirector["id"]

    # Check if a config already exists with the right defaultProvider
    existing_config_id = redirector.get("authenticatorConfig") or redirector.get("authenticationConfigId")
    if existing_config_id:
        r = api("GET", f"/realms/{realm}/authentication/config/{existing_config_id}", token)
        if r.ok and r.json().get("config", {}).get("defaultProvider") == idp_alias:
            print(f"  [skip] Default IDP already set to '{idp_alias}' in '{realm}'")
            return
        # Update the existing config
        cfg = r.json()
        cfg.setdefault("config", {})["defaultProvider"] = idp_alias
        r2 = api("PUT", f"/realms/{realm}/authentication/config/{existing_config_id}", token, json=cfg)
        r2.raise_for_status()
    else:
        # Create a new config linked to this execution
        r2 = api(
            "POST",
            f"/realms/{realm}/authentication/executions/{exec_id}/config",
            token,
            json={"alias": f"auto-redirect-to-{idp_alias}", "config": {"defaultProvider": idp_alias}},
        )
        r2.raise_for_status()

    print(f"  [OK]  Default IDP set to '{idp_alias}' in '{realm}' (login page auto-redirects)")


# ── Main setup ────────────────────────────────────────────────────────────────

def setup():
    wait_for_keycloak()
    token = get_admin_token()
    print("\n[1/4] Creating webseal-sim realm (simulates on-prem Webseal / MyABCSSO)\n")

    create_realm("webseal-sim", "Webseal / MyABCSSO (Simulation)", token)
    enable_unmanaged_attributes("webseal-sim", token)
    set_login_theme("webseal-sim", "abc-dark", token)

    # IDP client that Keycloak SP will use to authenticate against Webseal
    webseal_proxy_secret = secrets.token_hex(20)
    create_client(
        "webseal-sim", "keycloak-abc-sp", webseal_proxy_secret,
        redirect_uris=[
            f"{KC_PUBLIC_URL}/realms/abc-realm/broker/webseal-oidc/endpoint",
            f"{EXTERNAL_HOST}/*",   # required for post_logout_redirect_uri validation
        ],
        token=token,
    )

    # Users in Webseal simulation
    users = [
        ("abc.user1", "Password1!", "abc.user1@abc.com",  "basic"),
        ("abc.user2", "Password2!", "abc.user2@abc.com",  "premium"),
        ("abc.user3", "Password3!", "abc.user3@abc.com",  "premium"),
        ("abc.admin", "AdminPass!", "abc.admin@abc.com",  "admin"),
    ]
    for username, password, email, tier in users:
        create_user("webseal-sim", username, password, email, tier, token)

    # Protocol mapper so user_tier flows from Webseal JWT → Keycloak SP token
    add_protocol_mapper("webseal-sim", "keycloak-abc-sp", "user_tier", "user_tier", token)

    print("\n[2/4] Creating abc-realm (Service Provider — sits in front of Domain APIs)\n")

    create_realm("abc-realm", "ABC Service Provider", token)
    set_login_theme("abc-realm", "abc-dark", token)
    enable_unmanaged_attributes("abc-realm", token)

    # oauth2-proxy client
    create_client(
        "abc-realm", "oauth2-proxy", PROXY_SECRET,
        redirect_uris=[
            f"{EXTERNAL_HOST}/oauth2/callback",
            "http://localhost/oauth2/callback",
            f"{EXTERNAL_HOST}/*",   # required for post_logout_redirect_uri validation
        ],
        token=token,
    )

    # Protocol mappers so user_tier flows into the oauth2-proxy JWT
    add_protocol_mapper("abc-realm", "oauth2-proxy", "user_tier", "user_tier", token)

    print("\n[3/4] Wiring Webseal IDP → abc-realm federation\n")

    add_identity_provider(
        target_realm="abc-realm",
        alias="webseal-oidc",
        issuer_url=f"{KC_URL}/realms/webseal-sim",
        client_id="keycloak-abc-sp",
        client_secret=webseal_proxy_secret,
        token=token,
    )

    # Map user_tier from Webseal upstream token into abc-realm user attribute
    add_idp_attribute_mapper("abc-realm", "webseal-oidc", "user_tier", "user_tier", token)

    # Auto-redirect abc-realm login page straight to Webseal IDP — no form shown
    set_default_idp("abc-realm", "webseal-oidc", token)

    print("\n[4/4] Writing oauth2-proxy client secret to stdout\n")
    print(f"  OAUTH2_PROXY_CLIENT_SECRET={PROXY_SECRET}")
    print(f"\n[DONE] Keycloak setup complete.")
    print(f"  Admin console: {KC_URL.replace('/auth','')}  → admin:{ADMIN_PASS}")
    print(f"  webseal-sim realm: {KC_URL}/realms/webseal-sim/account")
    print(f"  abc-realm:         {KC_URL}/realms/abc-realm/account")


if __name__ == "__main__":
    setup()
