# DevOps Specification: `frontend`

This document provides the complete technical handover for DevOps engineers to containerize, orchestrate, and automate the `frontend` web application.

---

## 1. Service Profile & Runtime

| Property | Value |
| :--- | :--- |
| **Service Name** | `frontend` |
| **Client-Side Framework** | React 18 + Vite |
| **Production Web Server** | NGINX (Alpine-based) |
| **Target Port** | `80` (HTTP) |
| **Build Artifact** | Static HTML, CSS, JavaScript in `dist/` |

---

## 2. Build & Compilation Instructions (For Jenkins / Dockerfile)

### 2.1 Dependencies Installation:
```bash
npm ci
```

### 2.2 Compilation Step (Static Web Assets):
```bash
npm run build
```
*Output: Produces optimized, minified bundle in `dist/`.*

### 2.3 Automated Testing:
```bash
npm test
```

### 2.4 Production Runtime:
The compiled static assets in `dist/` are served by **NGINX**.
No Node.js runtime is needed in the production container!

---

## 3. DevOps Concept: Build-Time vs Runtime Environment Variables

In single-page applications (React/Vue/Angular), code executes inside the **end-user's web browser**, not on a server.
- Variables prefixed with `VITE_` (e.g. `VITE_API_URL`) are baked into the static bundle **at build time** (`npm run build`).
- In production, we do not hardcode backend URLs in the client bundle. Instead:
  1. The browser requests relative paths: `/api/auth/...`, `/api/products/...`, `/api/orders/...`, `/api/payments/...`.
  2. The hosting NGINX reverse-proxy container forwards these paths internally to the backend microservices.

---

## 4. Container Lifecycle & Probes

| Probe Type | Endpoint | Protocol | Expected Status | Description |
| :--- | :--- | :--- | :--- | :--- |
| **Liveness** | `/health/live` | HTTP | `200 OK` | Verifies NGINX master and worker processes are alive. |
| **Readiness** | `/` | HTTP | `200 OK` | Verifies index.html is servable. |

---

## 5. Dockerfile Architecture Guidelines (For Your Implementation)

When you write the `Dockerfile` for `frontend`:
1. **Multi-Stage Build**:
   - `Stage 1 (builder)`:
     ```dockerfile
     FROM node:20-alpine AS builder
     WORKDIR /app
     COPY package*.json ./
     RUN npm ci
     COPY . .
     RUN npm run build
     ```
   - `Stage 2 (runner)`:
     ```dockerfile
     FROM nginx:1.27-alpine
     COPY --from=builder /app/dist /usr/share/nginx/html
     COPY nginx.conf /etc/nginx/nginx.conf
     EXPOSE 80
     CMD ["nginx", "-g", "daemon off;"]
     ```
2. **Resulting Image**:
   - Extremely small (~25MB), blazingly fast, and completely free of Node.js vulnerabilities.
