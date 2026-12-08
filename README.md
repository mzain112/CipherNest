# CipherNest

CipherNest is a multi-tenant API gateway. Each company (organization) registers its backend services and endpoints. Their API traffic then goes through the gateway, which enforces security policies before forwarding each request.

It has three parts:

| Folder | What it is |
|---|---|
| `gateway/` | Node.js + Express. Runs the **gateway** (proxies customer traffic) and the **admin API** (`/api/...`) on one port. |
| `frontend/` | Angular 22 + Tailwind dashboard for super admins and company admins. |
| `backend/` | Older standalone version of the admin API. The frontend does not use it; everything now runs from `gateway/`. |

---

## How a request flows

A customer calls the gateway with the company's slug as the first path segment:

```
GET http://localhost:8080/{org-slug}/{endpoint path}
       e.g.  /softbirds/login   →   https://softbirds.vercel.app/login
```

The gateway (`gateway/proxyHandler.js`) then:

1. **Rejects suspicious paths** (`..`, `//`, encoded slashes, null bytes) → `400 bad_path`
2. **Finds the organization** from the URL slug. If it is unknown or not active → `404 unknown_tenant`
3. **Handles CORS** using the company's allowed origins (Settings page). Preflight requests are answered here.
4. **Matches a route** on method and path. Unregistered paths are blocked → `404 no_route`
5. **Checks path parameters** so they cannot escape their segment → `400 bad_param`
6. **Runs the route's policies** in a fixed order (see below)
7. **Forwards** the request to `service.baseUrl + upstreamPath`. It strips the caller's `x-api-key` and `x-ciphernest-*` headers, and adds `x-request-id`, `x-forwarded-*`, `x-ciphernest-consumer-id` and `x-ciphernest-role`.
8. **Logs** each request to `request_logs` with a decision (`allowed`, `denied`, `rate_limited`, `error`) and a `denyReason`.

> **Only the policies attached to a route run on it.** A route with no policies is open to anyone who knows its URL.

Routes and policies are kept in memory (`configStore.js`). The in-memory copy is reloaded when an admin changes something: the admin API writes a new row to `config_versions`, and every gateway instance polls for those rows (every `CONFIG_POLL_MS`, 5 s by default). API keys and consumers are always checked live in the database.

---

## Security policies

Policies are created per company and attached to endpoints. They always run in this order, cheapest checks first:

| Order | Type | What it checks | Settings | Failure |
|---|---|---|---|---|
| 1 | `HTTPS_ONLY` | The request came over HTTPS | none | `426 https_required` |
| 2 | `IP_ALLOWLIST` | The caller's IP is in the list | `cidrs`: 1–200 IPs or CIDR ranges | `403 ip_blocked` |
| 3 | `API_KEY` | `x-api-key` header is valid | none | `401 invalid_key` |
| 4 | `RATE_LIMIT` | Request count within a time window | `limit`, `windowSeconds`, `keyBy`: `api_key` or `ip` | `429 rate_limited` |
| 5 | `JWT_AUTH` | `Authorization: Bearer <jwt>` is signed by the company's identity provider | `jwksUrl` (public https), `issuer`, `audience`, `algorithm` (default RS256), `roleClaim` (default `role`) | `401 jwt_*` |
| 6 | `ACCESS_RULES` | The JWT role is allowed on this route | Per-role `ALLOW` / `DENY` rules | `403 rule_denied` / `no_matching_allow` |

`ACCESS_RULES` denies by default, and an explicit `DENY` beats an `ALLOW`. It needs `JWT_AUTH` on the same route to supply the role. An unknown policy type fails closed with `500`.

### API keys

- A company creates **consumers** (the apps that call its API), then generates keys for each consumer.
- Keys look like `cn_live_<random>`. Only a SHA-256 hash is stored, and the full key is shown **once** when it is created.
- A key is accepted only if it:
  - exists
  - is not revoked
  - is not expired
  - belongs to a consumer whose status is `active`
  - belongs to the **same organization as the URL slug**

  A key from another company gets the same `401` as a missing key.
- Keys are tied to the organization and the consumer, **not to a user**. The user who created a key (`createdBy`) is recorded for auditing only.
- Suspending a consumer disables all of its keys at once.
- The `scopes` column exists but is not enforced yet.

---

## Roles

| Role | Where | Can do |
|---|---|---|
| `SUPER_ADMIN` | Platform | Create, update and delete organizations, add endpoints, invite company admins, see activity for all companies |
| `TENANT_ADMIN` | One organization | Manage services, endpoints, policies, consumers, API keys and settings for their company |
| `TENANT_VIEWER` | One organization | Read-only: any non-GET request is refused |

There is no public sign-up. The super admin creates companies and invites their admins. An invited user sets a password through a link that is valid for 72 hours. A company user's organization always comes from their membership, never from the request.

Dashboard login uses a short-lived access token (`Authorization: Bearer`) and a refresh token in an HTTP-only cookie, which is rotated on each use. Login and set-password are limited to 20 attempts per 15 minutes.

---

## Admin API

Everything is mounted at `/api`. `api` is a reserved slug, so it can never clash with a company's traffic.

**Auth** (`/api/auth`): `POST /login`, `POST /set-password`, `POST /refresh`, `POST /logout`, `GET /me`

**Super admin** (`/api/superadmin`):
- `GET /activity`
- `GET|POST /organizations`
- `PATCH|DELETE /organizations/:id`
- `POST /organizations/:id/endpoints`
- `POST /organizations/:id/admins`
- `POST /organizations/:id/admins/:userId/invite`

**Company admin** (`/api/clientadmin`):
- `GET /overview`, `GET /activity`, `GET|PATCH /settings`
- `GET|POST /services`, `PATCH|DELETE /services/:id`
- `GET|POST /routes`, `PATCH|DELETE /routes/:id` (attach policies with `policyIds: [...]`)
- `GET|POST /policies`, `PATCH|DELETE /policies/:id` (a policy that is still attached to a route cannot be deleted)
- `GET|POST /consumers`, `PATCH /consumers/:id`
- `POST /consumers/:id/keys` (body: optional `expiresInDays`, 1–3650), `DELETE /keys/:id`

**Health:** `GET /__health`

---

## Setup

### Requirements
- Node.js and npm
- MySQL. The core tables must already exist: `npm run setup` only adds missing tables and columns. It does not create the whole schema.

### 1. Gateway + admin API

```bash
cd gateway
npm install
```

Create `gateway/.env`:

```env
DATABASE_URL=mysql://user:password@localhost:3306/ciphernest
GATEWAY_PORT=8080
CLIENT_URL=http://localhost:4200        # the dashboard origin allowed to call /api
TRUST_PROXY=                            # number of proxies in front (e.g. 1 behind Nginx); leave empty locally
CONFIG_POLL_MS=5000

# two different long random strings:
# node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=
ACCESS_TOKEN_EXPIRES=15m
```

> Set `TRUST_PROXY` correctly. If it is wrong, callers can spoof their IP, which breaks IP allowlists and rate limits.

Update the database and create the first super admin:

```bash
npm run setup -- you@example.com "Your Name"
```

This prints a link to choose your password. The script is safe to run again, and it never deletes data.

Start it:

```bash
npm run dev     # with nodemon
npm start       # plain node
```

### 2. Dashboard

```bash
cd frontend
npm install
npm start       # http://localhost:4200
```

The gateway address is set in `frontend/src/app/config.ts` (`GATEWAY_URL`). Change it when you deploy.

---

## Quick start: protect an endpoint

1. Log in as super admin and create an organization, e.g. slug `softbirds`. Invite its admin.
2. As the company admin:
   1. **Services:** add the backend, e.g. `https://softbirds.vercel.app`.
   2. **Endpoints:** add `POST /login` → `/login`.
   3. **Security policies:** create an `API_KEY` policy and **attach it to the endpoint**.
   4. **Consumers and keys:** create a consumer, then generate a key and copy it.
3. Call it:

```bash
curl -X POST http://localhost:8080/softbirds/login \
  -H 'x-api-key: cn_live_...' \
  -H 'Content-Type: application/json' \
  -d '{"email":"a@b.com","password":"..."}'
```

## Troubleshooting

Every response has an `X-Request-Id` header. Look it up on the **Activity** page, or in `request_logs`, to see its `denyReason`:

| `denyReason` | Meaning |
|---|---|
| `unknown_tenant` | Wrong or inactive org slug in the URL |
| `no_route` | No endpoint registered for this **method and path** |
| `bad_path` / `bad_param` | The path looked like a traversal attempt |
| `cors_origin` | The browser origin is not in the company's allowed origins |
| `https_required` | The route has `HTTPS_ONLY` and was called over http |
| `ip_blocked` | The caller's IP is not in the allowlist |
| `invalid_key` | The API key is missing, wrong, revoked or expired, belongs to another company, or its consumer is not active |
| `rate_limited` | Too many requests. See the `Retry-After` header. |
| `jwt_*` | The token is missing, invalid or expired, or the issuer or audience is wrong |
| `rule_denied` / `no_matching_allow` | Access rules blocked this role |
| `upstream_*` | The backend service failed or timed out (`502` / `504`) |
| `internal_error` | Gateway bug. Super admins can see `errorDetail`. |

---

## Planned: anomaly detection (not implemented yet)

The ideas below are design notes. The gateway does not enforce them today.

### Detection rules

**IP and geography**

| Rule | Suspicious condition | Action |
|---|---|---|
| IP-001 | Request from a blocked IP | Block |
| IP-002 | Request from a restricted country | Block or challenge |
| IP-003 | One API key used from distant locations within minutes | Flag |

**Payload attacks**

| Rule | Suspicious condition | Action |
|---|---|---|
| PAYLOAD-001 | SQL injection patterns in parameters | Reject or inspect |
| PAYLOAD-002 | Cross-site scripting payloads | Reject or sanitize |

**Authorization**

| Rule | Suspicious condition | Action |
|---|---|---|
| ACCESS-001 | Consumer accesses an unauthorized route | Return 403 |
| ACCESS-002 | Viewer attempts an administrative endpoint | Reject |
| ACCESS-003 | Consumer uses a route outside its assigned permissions | Reject |

**Business flows** (depend on the customer's logic)

| Rule | Suspicious condition | Example |
|---|---|---|
| BUSINESS-001 | Too many password reset requests | 50 resets in 2 minutes |
| BUSINESS-002 | Excessive account registrations | 100 registrations from one IP |
| BUSINESS-003 | Excessive payment attempts | 30 payment attempts in 1 minute |

### Risk scoring

Each detected event adds points to a request's or consumer's risk score:

| Event | Points |
|---|---|
| Invalid API key | 20 |
| Repeated failed authentication | 15 |
| Request from blocked IP | 50 |
| Sudden traffic spike | 25 |
| Suspicious payload | 40 |
| Unusual geographic access | 20 |
| Access to unauthorized route | 30 |

Example: invalid key (20) + traffic spike (25) + unusual location (20) = **65**.
