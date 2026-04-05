# APIM Policies — ABC Security Architecture
## Applying Policies to Azure APIM

This directory contains production-ready Azure APIM inbound policy XML files.
Apply them in order as a chain in APIM's "All APIs" global inbound policy block.

### Policy Execution Order

| File | Policy | Scope |
|------|---------|-------|
| `01-jwt-validate.xml` | Offline RS256 JWT validation | All APIs (global) |
| `02-accounts-claims.xml` | Fetch account claims (cached) | All Auth'd APIs |
| `03-authz-token.xml` | Generate AuthZ JWT with account claims | All Auth'd APIs |
| `04-opa-enforce.xml` | OPA policy check (fail-closed) | All Auth'd APIs |
| `05-header-inject-rate-limit.xml` | Header injection + rate limiting | All Auth'd APIs |
| `06-wildcard-routing.xml` | Generic wildcard URL routing | Per-API |

### How to Apply in Azure Portal

1. Open your APIM instance → **APIs** → **All APIs**
2. Click **Design** → **Inbound processing** → `</>` (XML editor)
3. Paste the contents of each policy file inside the `<inbound>` block (in order)

### Required APIM Named Values

Configure these in APIM → **Named values** before applying policies:

| Name | Type | Description |
|------|------|-------------|
| `authz-signing-key` | Secret | HS256 key for AuthZ JWT signing |

### Required APIM Certificates

Configure in APIM → **Certificates**:

| Certificate ID | Description |
|----------------|-------------|
| `keycloak-signing-cert` | Keycloak RS256 public signing certificate |

**Export Keycloak certificate:**
```bash
# Get Keycloak's RS256 public key
curl http://abc.authstack.local/auth/realms/abc-realm/protocol/openid-connect/certs \
  | python3 -c "
import sys, json, base64
from cryptography.hazmat.primitives.serialization import Encoding
from cryptography.hazmat.primitives.asymmetric.rsa import RSAPublicNumbers
keys = json.load(sys.stdin)['keys']
# Convert JWK to PEM and upload to APIM cert store
print(keys[0])
"
```

### Self-Hosted Gateway (Local Dev)

To run the Azure APIM Self-Hosted Gateway locally:
```bash
# Start everything including the real APIM gateway container
docker compose --profile azure up
```
Requires `APIM_ENDPOINT` and `APIM_GATEWAY_TOKEN` set in `.env`.

### ABC-Specific Requirements Addressed

| Requirement | Policy | Mechanism |
|-------------|---------|-----------|
| OIDC enforcement | `01-jwt-validate.xml` | `validate-jwt` policy |
| Wildcard routing | `06-wildcard-routing.xml` | `set-backend-service` |
| Token validation from browser cookie | `01-jwt-validate.xml` | Cookie → Authorization header |
| Relay headers to BFF | `05-header-inject-rate-limit.xml` | `set-header` policies |
| Generate AuthZ JWT with account claims | `02` + `03` policies | `send-request` + C# JWT build |
| OPA policy enforcement | `04-opa-enforce.xml` | `send-request` to OPA |
| Per-user rate limiting (not IP-based) | `05-header-inject-rate-limit.xml` | `rate-limit-by-key` |
| Strip JWT from forwarded request | `05-header-inject-rate-limit.xml` | `set-header` delete |
