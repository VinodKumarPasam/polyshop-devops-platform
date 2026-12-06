# ShopCloud Application Reference

This document describes the application as it currently exists in this repository. It is intended as a handoff for DevOps work and as context to share when asking for help with builds, containers, pipelines, domains, certificates, or Kubernetes.

> This is a learning project with working service implementations, not a production-ready commerce platform. Read [Known application risks](#known-application-risks-before-production) before exposing it to users or real payment systems.

## At a glance

| Service | Language and framework | Port | Database / dependency | Main responsibility |
| --- | --- | ---: | --- | --- |
| `frontend` | JavaScript, React 18, Vite; NGINX serves the built site and proxies APIs | NGINX `80`; Vite dev server `3000` | None | Browser UI and same-origin `/api/...` requests |
| `auth-service` | TypeScript, Node.js, Express | `5001` | PostgreSQL database `auth_db` | Registration, login, JWT issuance and verification |
| `product-service` | Python, FastAPI, Uvicorn | `5002` | MongoDB database `product_db`, collection `products` | Product catalog and stock reservation |
| `order-service` | Go, Gin | `5003` | PostgreSQL database `order_db`; Redis | Authenticated order workflow and order event publishing |
| `payment-service` | Java 21, Spring Boot | `5004` | PostgreSQL database `payment_db` in `prod`; H2 in `dev` | Payment transaction simulation, lookup and refunds |

Each service owns its data store. The current code does not use one shared application database. PostgreSQL is expected to run as three separate logical databases (and normally separate credentials): `auth_db`, `order_db`, and `payment_db`.

## Architecture and request flow

```mermaid
flowchart LR
    B[Browser] -->|HTTP or public HTTPS| FE[Frontend / NGINX :80]
    FE -->|/api/auth/*| A[auth-service :5001]
    FE -->|/api/products/*| P[product-service :5002]
    FE -->|/api/orders/*| O[order-service :5003]
    FE -->|/api/payments/*| PAY[payment-service :5004]
    A --> ADB[(PostgreSQL auth_db)]
    P --> MDB[(MongoDB product_db)]
    O --> ODB[(PostgreSQL order_db)]
    O --> R[(Redis)]
    PAY --> PAYDB[(PostgreSQL payment_db / H2 dev)]
    O -->|verify JWT| A
    O -->|reserve stock| P
    O -->|process payment| PAY
```

The frontend API client uses relative paths, so the browser calls the same origin that served the UI. In the current `nginx.conf`, NGINX routes those paths to fixed service DNS names. It proxies auth, product, and order traffic to HTTPS endpoints; payment is proxied over HTTP. The NGINX container itself listens on HTTP port 80 and does not currently terminate public HTTPS.

### Main order flow

1. The browser posts login or registration requests to `/api/auth/...`. Auth stores users in PostgreSQL and returns a JWT.
2. The browser posts `{ "items": [...] }` to `/api/orders` with `Authorization: Bearer <token>`.
3. Order service asks auth service to verify the token at `POST /api/auth/verify`.
4. Order service asks product service to reserve inventory at `POST /api/products/reserve`.
5. Order service computes the amount from the submitted item prices, writes order rows inside a PostgreSQL transaction, and asks payment service to process the payment.
6. After the order transaction commits, order service publishes an `ORDER_CREATED` message to Redis channel `orders:events`. Redis publish failure is currently ignored.

The order service is the only service that currently coordinates all three backend dependencies (auth, product and payment). Product reservation is an HTTP request, not part of the order database transaction.

## Service interfaces

| Service | Current routes |
| --- | --- |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/verify`, `GET /api/auth/me`, `GET /health/live`, `GET /health/ready` |
| Product | `GET /api/products`, `GET /api/products/{product_id}`, `POST /api/products`, `POST /api/products/reserve`, `GET /health/live`, `GET /health/ready` |
| Order | `POST /api/orders`, `GET /api/orders`, `GET /health/live`, `GET /health/ready` |
| Payment | `POST /api/payments/process`, `GET /api/payments/{transactionId}`, `GET /api/payments/order/{orderId}`, `POST /api/payments/refund`, `GET /health/live`, `GET /health/ready`; Actuator health and metrics routes are also configured |
| Frontend | Static React app; NGINX serves `/` and a synthetic `GET /health/live` response, then proxies `/api/...` |

The frontend currently calls auth registration/login/profile, product list, order create/list, and payment lookup. It does not directly call the product create or inventory reserve endpoints.

## Databases and initialization

| Store | Used by | Connection settings | Schema/data behavior |
| --- | --- | --- | --- |
| PostgreSQL `auth_db` | Auth | `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`; optional `DB_SSL` | Auth creates the `users` table during startup and retries connection attempts. |
| MongoDB `product_db` | Product | `MONGO_HOST`, `MONGO_PORT`, `MONGO_USER`, `MONGO_PASSWORD`, `MONGO_DB`, `MONGO_AUTH_SOURCE` | Product retries a ping on startup and seeds three sample products when the collection is empty. |
| PostgreSQL `order_db` | Order | `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSLMODE` | Order creates `orders` and `order_items` tables during startup. |
| Redis | Order | `REDIS_HOST`, `REDIS_PORT`, optional `REDIS_PASSWORD` | Used for publishing order events; startup continues if Redis ping fails, and readiness currently treats Redis as non-fatal. |
| H2 / PostgreSQL `payment_db` | Payment | `SPRING_PROFILES_ACTIVE=dev` selects H2; `prod` selects PostgreSQL using `DB_*` settings | JPA updates the dev schema and validates the production schema. |

For services that support it, secrets can be supplied as a normal variable or via a corresponding `_FILE` variable (for example, `DB_PASSWORD_FILE`). Check the service config before assuming every setting supports `_FILE`; Payment uses Spring property placeholders and currently documents direct environment variables.

## Configuration and local service URLs

The application listens on these container ports by default: auth `5001`, product `5002`, order `5003`, payment `5004`. The frontend's NGINX listens on `80`. Keep these container ports distinct from host-published ports in Docker Compose or NodePort / Ingress ports in Kubernetes.

Order service upstream URLs are configured with `AUTH_SERVICE_URL`, `PRODUCT_SERVICE_URL`, and `PAYMENT_SERVICE_URL`. Defaults in code are localhost URLs; for containers these must point to service DNS names (such as `https://auth-service:5001`). Payment defaults to `http://localhost:5004` because payment uses HTTP by default. `REDIS_HOST` and each service's database host likewise need to resolve to the corresponding Compose/Kubernetes service name inside the network.

TLS behavior must be configured consistently across the client and server:

- Auth, product, and order read `TLS_ENABLED` and default to `false` in code. They need `TLS_CERT_PATH` and `TLS_KEY_PATH` when HTTPS is enabled. Order's inter-service HTTP client can trust a private CA through `CA_CERT_PATH`.
- The current NGINX config expects auth, product, and order to be HTTPS. Set those services to TLS enabled and mount the correct certificates, or deliberately change the proxy upstreams to HTTP for a trusted internal network.
- Payment defaults to HTTP. Its production profile can enable HTTPS with a PKCS12 keystore via `TLS_ENABLED`, `TLS_KEYSTORE_PATH`, and `TLS_KEYSTORE_PASSWORD`. Its current TLS setup is separate from the PEM certificates used by the other services.
- The current setup provides server-side TLS where configured; it is **not mTLS**. Certificate `clientAuth` usage in a certificate does not enable client-certificate verification by itself.
- Health endpoints use the same protocol as the service listener. Configure container probes to use HTTPS when the service has TLS enabled and HTTP otherwise.

## Custom domain and public TLS certificate

The simplest deployment design is to terminate public TLS at an Ingress or load balancer and keep backend service DNS names private. In this design the domain belongs to the edge; internal service URLs remain `auth-service`, `product-service`, and so on.

1. Choose the public hostname, for example `shop.example.com`, and create a DNS `A`/`AAAA` record or `CNAME` pointing to the Ingress/load balancer address.
2. Obtain a certificate whose Subject Alternative Name (SAN) includes that hostname. A wildcard certificate is valid only for names covered by its wildcard and must come from a trusted issuer for public traffic.
3. Configure the Ingress host to `shop.example.com` and attach the TLS certificate/key (in Kubernetes this is commonly a `kubernetes.io/tls` Secret, or a certificate-manager resource that creates one).
4. Route public `/` traffic to the frontend service. Keep `/api/...` on the same public host and let frontend NGINX proxy those paths to backend service DNS names, or route the API paths through the Ingress to backend Services.
5. If using the current NGINX container as the public TLS endpoint instead of Ingress, add a `listen 443 ssl` server, set `server_name shop.example.com`, provide the certificate and key paths, and expose only 443 (plus 80 if redirecting HTTP to HTTPS). The repository's current NGINX config has no 443 listener, so a certificate alone will not enable HTTPS.
6. Update frontend NGINX `server_name` from `localhost` if desired. The browser API client uses relative `/api/...` URLs, so changing the domain normally requires no React source change and no `VITE_API_URL` value.
7. Keep internal certificates aligned with internal DNS names. If you rename Kubernetes Services or call a backend by a new internal hostname over HTTPS, that hostname must be in that service certificate's SAN and be trusted by the caller. A public web hostname does not need to be added to every backend certificate when TLS terminates at Ingress.

Do not use the repository's development CA/private keys for a real deployment. Provision and rotate private keys as secrets, and ensure the public CA certificate is available to internal clients that verify private service certificates. The current NGINX proxy disables upstream certificate verification for auth/product/order; enable verification and mount/configure the trusted CA before treating those connections as secure.

## Health probes and observability

All backends expose `/health/live` and `/health/ready`. Liveness reports whether the service process is responding; readiness checks its primary database. Payment also configures Spring Actuator health probes and Prometheus metrics at `/actuator/prometheus` (when the `prod`/Actuator configuration is active). The frontend NGINX returns `200` at `/health/live`; `/` is a suitable readiness check.

The scripts in `scripts/` provide a cross-service test runner and post-deployment health check. They require each service's runtime/build tools and running services where applicable; use the relevant service test command in CI and archive its native test reports.

## Known application risks before production

These are code-level findings to address before deploying real users or payments. They are listed here so infrastructure work does not hide them:

1. **Registration can grant admin.** `auth-service/src/routes/auth.ts` accepts `role: "admin"` during public registration. Public registration should assign a non-privileged role, with admin provisioning handled separately.
2. **Order prices come from the client.** `order-service` totals `price * quantity` from the request rather than loading authoritative prices from product service. A caller can submit a lower price. Order service should use server-side catalog prices and validate currency/amount.
3. **Order workflow is not atomic across services.** Inventory is reserved before the order transaction and is not released if later steps fail. Payment can succeed before the order transaction commits. Add compensation/saga behavior and durable payment/order state before treating checkout as reliable.
4. **Product reservation can partially decrement stock.** The product service reserves items one by one. If a later item fails, earlier stock decrements are not rolled back. Use a transaction-capable MongoDB deployment and transaction, or implement a tested compensating release strategy.
5. **Order status is written as `COMPLETED` before payment and items are committed.** Use explicit states such as `PENDING_PAYMENT`, `PAID`, and `FAILED`, with transitions reflecting the actual workflow.
6. **Redis event publishing is best-effort.** Publish errors are ignored, and Redis Pub/Sub is not durable. Use an outbox/stream or a durable broker if events must not be lost.
7. **Development secrets have fallback values.** Auth, product, and order have development defaults in source config. Production startup should fail closed when required secrets are missing; never rely on those fallback values in deployment.
8. **TLS setup needs deployment alignment.** TLS defaults off in service code while the current NGINX proxies expect HTTPS for three services. Upstream verification is disabled in NGINX, and the architecture does not configure mTLS. Choose a consistent TLS boundary and verify certificates.
9. **Payment service behavior is a mock.** The configured provider defaults to `mock`; this code does not establish a real payment gateway integration.
10. **Private keys are present in the repository.** Treat checked-in keys as compromised development material: rotate them and do not use them for public or production deployments.

## Build and test entry points

Run commands from the indicated service directory (CI should install dependencies from the lockfile/pinned requirements first):

| Service | Build / type check | Tests |
| --- | --- | --- |
| Auth | `npm run build`; `npm run lint` currently runs `tsc --noEmit` | `npm test` |
| Product | Python package is interpreted; install `requirements.txt` | `python -m pytest tests/ -v --tb=short` |
| Order | `go build ./...` | `go test ./...` |
| Payment | `mvn -B package` | `mvn -B test` |
| Frontend | `npm run build` | `npm test` |

Build and test success must be confirmed in an environment with Node.js/npm, Python and requirements, Go, and Maven/JDK installed. The repository's combined test script does not replace per-service build checks.

## Copyable project context for future assistance

> I am working on ShopCloud, a learning microservices/DevOps repository. It has a React/Vite frontend served by NGINX, a TypeScript/Express auth service with PostgreSQL, a FastAPI product service with MongoDB, a Go/Gin order service with PostgreSQL and Redis, and a Java 21/Spring Boot payment service with H2 in dev and PostgreSQL in prod. The browser uses same-origin `/api/...` routes through NGINX. Order verifies JWTs with auth, reserves stock with product, and calls payment; it then stores order rows and publishes an event to Redis. The backend ports are 5001–5004. Auth/product/order can use HTTPS but default to HTTP in code; current NGINX proxies expect HTTPS for those three. Payment defaults to HTTP. Public custom-domain TLS should normally terminate at Ingress/load balancer; internal service DNS and certificate SANs remain separate. Before production, address the risks in `docs/application-reference.md`, especially admin registration, client-supplied prices, non-atomic checkout/inventory, insecure development defaults, and checked-in private keys. Please inspect the actual repository files before proposing infrastructure or application changes.
