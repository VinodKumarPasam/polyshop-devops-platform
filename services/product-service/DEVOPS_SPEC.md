# DevOps Specification: `product-service`

This document provides the complete technical handover for DevOps engineers to containerize, orchestrate, and automate the `product-service`.

---

## 1. Service Profile & Runtime

| Property | Value |
| :--- | :--- |
| **Service Name** | `product-service` |
| **Language Runtime** | Python 3.11+ / 3.12+ |
| **Web Server** | Uvicorn (ASGI) |
| **Framework** | FastAPI |
| **Package Manager** | `pip` (reads `requirements.txt`) |
| **Target Port** | `5002` (configurable via `PORT`) |
| **Supported Protocols** | HTTP (default) / HTTPS (configurable) |

---

## 2. Build & Compilation Instructions (For Jenkins / Dockerfile)

### 2.1 Dependencies Installation:
```bash
pip install --no-cache-dir -r requirements.txt
```
*Tip for Dockerfile caching: Always copy only `requirements.txt` first, run `pip install`, and then copy application code to leverage Docker layer caching.*

### 2.2 Unit Testing:
```bash
pytest
```

### 2.3 Production Runtime Command:
```bash
python -m app.main
```
Or running directly via Uvicorn CLI:
```bash
uvicorn app.main:app --host 0.0.0.0 --port 5002 --ssl-keyfile /certs/product-service.key --ssl-certfile /certs/product-service.crt
```

---

## 3. Configuration & Environment Variables Matrix

The service supports reading values directly from **environment variables** or from **secret files** (by appending `_FILE`, ideal for Kubernetes and Docker secret volume mounts).

| Variable Name | Secret File Equivalent | Required? | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `PORT` | - | No | `5002` | Listening port |
| `ENVIRONMENT` | - | No | `development` | Set to `production` in Docker/K8s |
| `LOG_LEVEL` | - | No | `info` | Logging verbosity (`debug`, `info`, `warning`, `error`) |
| `MONGO_HOST` | - | **Yes** | `localhost` | MongoDB host (`product-db` in Docker/K8s) |
| `MONGO_PORT` | - | No | `27017` | MongoDB port |
| `MONGO_USER` | `MONGO_USER_FILE` | **Yes** | `product_user` | MongoDB username |
| `MONGO_PASSWORD` | `MONGO_PASSWORD_FILE`| **Yes** | - | MongoDB password |
| `MONGO_DB` | - | **Yes** | `product_db` | Database name |
| `MONGO_AUTH_SOURCE` | - | No | `admin` | Authentication database |
| `TLS_ENABLED` | - | No | `false` | Enable HTTPS server |
| `TLS_CERT_PATH` | - | If TLS enabled | - | Path to `product-service.crt` |
| `TLS_KEY_PATH` | - | If TLS enabled | - | Path to `product-service.key` |
| `CA_CERT_PATH` | - | Optional | - | Path to `ca.crt` (Root CA) |

---

## 4. Database Dependency & Seeding

- **Database Engine**: MongoDB 7.0+
- **Database Name**: `product_db`
- **Auto-seeding**: If the `products` collection is empty on startup, the service automatically seeds 3 initial DevOps book/course catalog items.
- **Connection Retry**: The service uses an async retry loop with exponential backoff on startup (up to 10 attempts), so it safely waits for MongoDB to become ready.

---

## 5. Container Lifecycle & Probes

| Probe Type | Endpoint | Protocol | Expected Status | Description |
| :--- | :--- | :--- | :--- | :--- |
| **Liveness** | `/health/live` | HTTPS/HTTP | `200 OK` | Verifies Python Uvicorn event loop is responsive. |
| **Readiness** | `/health/ready` | HTTPS/HTTP | `200 OK` (or `503 Service Unavailable`) | Executes a ping command on MongoDB. Traffic is routed only when DB is ready. |

---

## 6. Dockerfile Architecture Guidelines (For Your Implementation)

When you write the `Dockerfile` for `product-service`:
1. **Base Image**: Use `python:3.12-slim` (or `alpine`) to keep the image minimal.
2. **Environment Flags**:
   - `ENV PYTHONDONTWRITEBYTECODE=1` (prevents `.pyc` files from cluttering the container).
   - `ENV PYTHONUNBUFFERED=1` (ensures logs are streamed immediately to stdout for Docker/K8s log drivers).
3. **Security (Non-Root User)**:
   - Create a non-root user:
     ```dockerfile
     RUN groupadd -g 10001 appuser && useradd -u 10001 -g appuser -s /bin/sh appuser
     USER appuser
     ```
4. **Volume Mounts for SSL**:
   - Mount certificate files with read permissions for `appuser`.
