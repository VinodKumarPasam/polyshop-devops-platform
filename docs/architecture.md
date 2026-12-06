# ShopCloud Architecture Document

## System Overview

ShopCloud is a cloud-native e-commerce platform built on a polyglot microservices architecture. The platform is designed to demonstrate real-world enterprise patterns for DevOps engineers learning containerization, orchestration, and CI/CD automation.

For implementation details, exact routes, environment variables, custom-domain and TLS guidance, and known application risks, see the [Application Reference](application-reference.md).

---

## Service Architecture

```mermaid
graph LR
    subgraph "Client Tier"
        Browser["Web Browser"]
    end

    subgraph "Edge Layer"
        FE["Frontend<br/>React + NGINX<br/>:80"]
    end

    subgraph "Application Tier (service TLS configurable)"
        AUTH["auth-service<br/>Node.js + TypeScript<br/>:5001"]
        PROD["product-service<br/>Python + FastAPI<br/>:5002"]
        ORD["order-service<br/>Go + Gin<br/>:5003"]
        PAY["payment-service<br/>Java + Spring Boot<br/>:5004"]
    end

    subgraph "Data Tier"
        PG1[("PostgreSQL<br/>auth_db")]
        PG2[("PostgreSQL<br/>order_db")]
        PG3[("PostgreSQL<br/>payment_db")]
        MONGO[("MongoDB<br/>product_db")]
        REDIS[("Redis<br/>Cache + PubSub")]
    end

    Browser --> FE
    FE -->|/api/auth/*| AUTH
    FE -->|/api/products/*| PROD
    FE -->|/api/orders/*| ORD
    FE -->|/api/payments/*| PAY

    ORD -->|"Verify JWT"| AUTH
    ORD -->|"Reserve Stock"| PROD
    ORD -->|"Process Payment"| PAY
    ORD -->|"Publish Events"| REDIS

    AUTH --> PG1
    ORD --> PG2
    ORD --> REDIS
    PAY --> PG3
    PROD --> MONGO
```

---

## Inter-Service Communication Matrix

| Source | Target | Protocol | Endpoint | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `frontend` | `auth-service` | HTTP → NGINX proxy → HTTPS | `/api/auth/*` | User authentication |
| `frontend` | `product-service` | HTTP → NGINX proxy → HTTPS | `/api/products/*` | Product catalog |
| `frontend` | `order-service` | HTTP → NGINX proxy → HTTPS | `/api/orders/*` | Order management |
| `frontend` | `payment-service` | HTTP → NGINX proxy → HTTP | `/api/payments/*` | Payment access |
| `order-service` | `auth-service` | Internal HTTPS (server TLS) | `POST /api/auth/verify` | JWT token validation |
| `order-service` | `product-service` | Internal HTTPS (server TLS) | `POST /api/products/reserve` | Inventory reservation |
| `order-service` | `payment-service` | Internal HTTP by default | `POST /api/payments/process` | Payment authorization |
| `order-service` | `redis` | TCP | `PUBLISH orders:events` | Event broadcasting |

---

## Data Storage Architecture

| Database | Type | Service Owner | Data Model | Persistence Strategy |
| :--- | :--- | :--- | :--- | :--- |
| `auth_db` | PostgreSQL 16 | auth-service | Relational (users, audit_log) | Docker Volume / EBS |
| `order_db` | PostgreSQL 16 | order-service | Relational (orders, order_items) | Docker Volume / EBS |
| `payment_db` | PostgreSQL 16 | payment-service | Relational (payment_transactions, refunds) | Docker Volume / EBS |
| `product_db` | MongoDB 7 | product-service | Document (products collection) | Docker Volume / EBS |
| Redis 7 | In-Memory | order-service | Key-Value + Pub/Sub | Ephemeral (no persistence) |

---

## Security Architecture

### Internal PKI (Public Key Infrastructure)
- **Root CA:** Self-signed `ShopCloud-Root-CA` (4096-bit RSA, 10-year validity)
- **Service Certificates:** Per-service X.509 certs signed by Root CA (825-day validity)
- **SAN Entries:** Each cert includes `localhost`, Docker service names, and Kubernetes FQDNs
- **Trust Model:** Order service can load `ca.crt` to verify private HTTPS upstream certificates. TLS is configurable and mTLS is not currently implemented.

### Secrets Management Strategy
| Environment | Mechanism |
| :--- | :--- |
| Local Dev | `.env` files (git-ignored) |
| Docker Compose | `env_file` + Docker secrets |
| Kubernetes | `Secret` objects (base64) + Sealed Secrets |
| AWS ECS/EKS | AWS Secrets Manager + IAM Roles |

---

## Network Architecture

### Docker Compose Networking
- Single custom bridge network: `shopcloud-network`
- All services discoverable by container name (e.g., `auth-service:5001`)
- Only frontend port 80 is published to the host

### Kubernetes Networking
- Namespace: `shopcloud`
- ClusterIP Services for internal communication
- Ingress Controller (NGINX Ingress) for external traffic
- NetworkPolicies to restrict pod-to-pod communication

---

## Resource Allocation Guidelines

| Service | CPU Request | CPU Limit | Memory Request | Memory Limit | Replicas |
| :--- | :--- | :--- | :--- | :--- | :--- |
| auth-service | 100m | 500m | 128Mi | 256Mi | 2 |
| product-service | 100m | 500m | 128Mi | 256Mi | 2 |
| order-service | 100m | 500m | 64Mi | 128Mi | 2 |
| payment-service | 250m | 1000m | 512Mi | 1024Mi | 2 |
| frontend | 50m | 200m | 64Mi | 128Mi | 2 |
