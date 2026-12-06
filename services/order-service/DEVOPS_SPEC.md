# DevOps Specification: `order-service`

This document provides the complete technical handover for DevOps engineers to containerize, orchestrate, and automate the `order-service`.

---

## 1. Service Profile & Runtime

| Property | Value |
| :--- | :--- |
| **Service Name** | `order-service` |
| **Language Runtime** | Go (1.22+ or 1.24+) |
| **Framework** | Gin Web Framework |
| **Build Target** | Statically linked Linux binary (`CGO_ENABLED=0 GOOS=linux`) |
| **Target Port** | `5003` (configurable via `PORT`) |
| **Supported Protocols** | HTTP (default) / HTTPS (configurable) |

---

## 2. Build & Compilation Instructions (For Jenkins / Dockerfile)

### 2.1 Dependencies Download:
```bash
go mod download
```

### 2.2 Compilation Step (Production Binary):
```bash
CGO_ENABLED=0 GOOS=linux go build -ldflags="-w -s" -o order-service ./cmd/main.go
```
*Note: `-ldflags="-w -s"` strips debug information and symbol tables, reducing the binary size by ~30-40%.*

### 2.3 Unit Testing:
```bash
go test -v ./...
```

### 2.4 Production Runtime Command:
```bash
./order-service
```
*In Docker, the runtime image can be `scratch` or `alpine:3.20` containing only this single binary and the SSL certificates.*

---

## 3. Configuration & Environment Variables Matrix

| Variable Name | Secret File Equivalent | Required? | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `PORT` | - | No | `5003` | Listening port |
| `ENVIRONMENT` | - | No | `development` | Set to `production` in Docker/K8s |
| `LOG_LEVEL` | - | No | `info` | Logging verbosity |
| `DB_HOST` | - | **Yes** | `localhost` | PostgreSQL host (`order-db` in Docker/K8s) |
| `DB_PORT` | - | No | `5432` | PostgreSQL port |
| `DB_USER` | `DB_USER_FILE` | **Yes** | `order_user` | PostgreSQL user |
| `DB_PASSWORD` | `DB_PASSWORD_FILE` | **Yes** | - | PostgreSQL password |
| `DB_NAME` | - | **Yes** | `order_db` | PostgreSQL database name |
| `DB_SSLMODE` | - | No | `disable` | SSL mode for Postgres |
| `REDIS_HOST` | - | **Yes** | `localhost` | Redis host (`redis-cache` in Docker/K8s) |
| `REDIS_PORT` | - | No | `6379` | Redis port |
| `REDIS_PASSWORD`| `REDIS_PASSWORD_FILE`| No | - | Redis auth password |
| `AUTH_SERVICE_URL` | - | **Yes** | `https://localhost:5001` | URL of auth-service for JWT validation |
| `PRODUCT_SERVICE_URL` | - | **Yes** | `https://localhost:5002` | URL of product-service for stock reservation |
| `PAYMENT_SERVICE_URL` | - | **Yes** | `http://localhost:5004` | URL of payment-service for payment settlement |
| `TLS_ENABLED` | - | No | `false` | Enable HTTPS server |
| `TLS_CERT_PATH` | - | If TLS enabled | - | Path to `order-service.crt` |
| `TLS_KEY_PATH` | - | If TLS enabled | - | Path to `order-service.key` |
| `CA_CERT_PATH` | - | **Yes (if HTTPS upstream)** | - | Path to `ca.crt` to trust internal HTTPS calls |

---

## 4. Upstream Service Dependencies & Inter-Service Security

1. **`auth-service`**:
   - `order-service` calls `POST /api/auth/verify` on `auth-service` over internal HTTPS to validate the customer's JWT token.
   - Requires `CA_CERT_PATH` pointing to `ca.crt` to verify `auth-service.crt` without TLS errors.
2. **`product-service`**:
   - `order-service` calls `POST /api/products/reserve` over internal HTTPS to atomically reserve items.
3. **`payment-service`**:
   - `order-service` calls `POST /api/payments/process` over internal HTTP by default. Configure both services consistently if payment HTTPS is enabled.
4. **`redis`**:
   - Publishes order events (`orders:events` channel).


---

## 5. Container Lifecycle & Probes

| Probe Type | Endpoint | Protocol | Expected Status | Description |
| :--- | :--- | :--- | :--- | :--- |
| **Liveness** | `/health/live` | HTTPS/HTTP | `200 OK` | Verifies Go process is alive. |
| **Readiness** | `/health/ready` | HTTPS/HTTP | `200 OK` (or `503 Service Unavailable`) | Pings PostgreSQL and Redis. Traffic will only route when healthy. |

---

## 6. Dockerfile Architecture Guidelines (For Your Implementation)

When you write the `Dockerfile` for `order-service`:
1. **Multi-stage Build**:
   - `Stage 1 (builder)`: `FROM golang:1.22-alpine AS builder`, install `ca-certificates` and `git`, run `go mod download`, build the binary with `CGO_ENABLED=0`.
   - `Stage 2 (runner)`: `FROM alpine:3.20` or `FROM scratch`.
2. **Image Size**:
   - Because Go compiles to a standalone binary, the final image size will be around **15MB - 20MB**!
3. **CA Certificates in Runner**:
   - If using `scratch`, remember to copy `/etc/ssl/certs/ca-certificates.crt` from the builder so Go can make outbound HTTPS calls!
4. **Security**:
   - Run as non-root user (`USER 10001:10001`).
