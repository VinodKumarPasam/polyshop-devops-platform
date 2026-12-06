# DevOps Specification: `auth-service`

This document provides the complete technical handover for DevOps engineers to containerize, orchestrate, and automate the `auth-service`.

---

## 1. Service Profile & Runtime

| Property | Value |
| :--- | :--- |
| **Service Name** | `auth-service` |
| **Language Runtime** | Node.js (v20+ or v22+ LTS) |
| **Build Tooling** | TypeScript (`tsc`) |
| **Package Manager** | `npm` (recommends `npm ci --omit=dev` for production) |
| **Target Port** | `5001` (configurable via `PORT`) |
| **Supported Protocols** | HTTP (default) / HTTPS (configurable) |

---

## 2. Build & Compilation Instructions (For Jenkins / Dockerfile)

### 2.1 Dependencies Installation:
```bash
npm ci
```
*Note: Use `npm ci` rather than `npm install` in CI/CD and Docker builds to ensure exact versions from `package-lock.json`.*

### 2.2 Compilation Step:
```bash
npm run build
```
*Output: Compiles TypeScript code from `src/` to JavaScript in `dist/`.*

### 2.3 Unit Testing & Linting:
```bash
npm run lint
npm test
```

### 2.4 Production Runtime Command:
```bash
node dist/server.js
```
*Note: Only production dependencies (`dependencies` in `package.json`) and the compiled `dist/` directory are needed in the final runtime container.*

---

## 3. Configuration & Environment Variables Matrix

The service supports reading values directly from **environment variables** or from **secret files** (by appending `_FILE`, ideal for Kubernetes and Docker secret volume mounts).

| Variable Name | Secret File Equivalent | Required? | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `PORT` | - | No | `5001` | Listening port |
| `NODE_ENV` | - | No | `development` | Set to `production` in Docker/K8s |
| `LOG_LEVEL` | - | No | `info` | Logging verbosity |
| `DB_HOST` | - | **Yes** | `localhost` | PostgreSQL host (`auth-db` in Docker/K8s) |
| `DB_PORT` | - | No | `5432` | PostgreSQL port |
| `DB_USER` | `DB_USER_FILE` | **Yes** | `auth_user` | Database username |
| `DB_PASSWORD` | `DB_PASSWORD_FILE` | **Yes** | - | Database user password |
| `DB_NAME` | - | **Yes** | `auth_db` | PostgreSQL database name |
| `DB_SSL` | - | No | `false` | Enable TLS connection to Postgres |
| `JWT_SECRET` | `JWT_SECRET_FILE` | **Yes** | - | Secret string used to sign JWT tokens |
| `JWT_EXPIRES_IN` | - | No | `24h` | Token expiration time |
| `TLS_ENABLED` | - | No | `false` | Enable HTTPS server |
| `TLS_CERT_PATH` | - | If TLS enabled | - | Path to `auth-service.crt` |
| `TLS_KEY_PATH` | - | If TLS enabled | - | Path to `auth-service.key` |
| `CA_CERT_PATH` | - | Optional | - | Path to `ca.crt` (Root CA) |

---

## 4. Database Dependency & Migrations

- **Database Engine**: PostgreSQL 16
- **Database Name**: `auth_db`
- **Auto-migration**: The service automatically creates the `users` table on startup if it does not exist.
- **Connection Retry**: The service attempts to connect up to 10 times with exponential backoff on startup, tolerating initial database startup lag in Docker Compose and Kubernetes.

---

## 5. Container Lifecycle & Probes

| Probe Type | Endpoint | Protocol | Expected Status | Description |
| :--- | :--- | :--- | :--- | :--- |
| **Liveness** | `/health/live` | HTTPS/HTTP | `200 OK` | Verifies Node process is running. Kubernetes restarts pod if this fails. |
| **Readiness** | `/health/ready` | HTTPS/HTTP | `200 OK` (or `503 Service Unavailable`) | Executes `SELECT 1` on DB. Traffic will not route here until DB responds. |

### Graceful Termination (`SIGTERM`):
When Docker or Kubernetes stops a container:
1. The process stops accepting new HTTP connections.
2. Drains active requests (up to a 10s grace period).
3. Closes PostgreSQL client connection pool.
4. Exits with return code `0`.

---

## 6. Dockerfile Architecture Guidelines (For Your Implementation)

When you write the `Dockerfile` for `auth-service`:
1. **Multi-stage Build**:
   - `Stage 1 (builder)`: Use `node:20-alpine`, copy `package*.json`, `tsconfig.json`, `src/`, run `npm ci` and `npm run build`.
   - `Stage 2 (runner)`: Use `node:20-alpine`, install only production packages (`npm ci --omit=dev`), copy `dist/` from builder.
2. **Security**:
   - Add a non-root user (e.g. `USER node` or create `appuser:appgroup` with UID 10001).
3. **Certificates & Secrets**:
   - Ensure the user has permissions to read certificates mounted into `/etc/ssl/certs` or secrets mounted at `/run/secrets/`.
