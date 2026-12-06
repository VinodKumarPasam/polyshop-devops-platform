# ADR-001: Polyglot Microservices Architecture

**Status:** Accepted  
**Date:** 2026-10-17  
**Decision Makers:** Platform Engineering Team

## Context

ShopCloud needs a microservices architecture that exposes DevOps engineers to the full spectrum of real-world application runtimes, build tools, dependency managers, and deployment patterns they will encounter in enterprise environments.

## Decision

We adopt a **polyglot microservices architecture** with the following technology choices:

| Service | Language | Framework | Rationale |
| :--- | :--- | :--- | :--- |
| auth-service | TypeScript (Node.js) | Express | Most common for API services; teaches `npm ci`, `tsc`, multi-stage Docker |
| product-service | Python 3.12 | FastAPI | Teaches `pip`, virtual environments, `requirements.txt`, ASGI servers |
| order-service | Go 1.22 | Gin | Teaches static binary compilation, minimal Docker images (`scratch`/`alpine`) |
| payment-service | Java 21 | Spring Boot 3.3 | Teaches Maven lifecycle, fat JAR packaging, JVM container tuning flags |
| frontend | React 18 | Vite | Teaches build-time vs runtime env vars, NGINX reverse proxy, SPA routing |

## Consequences

### Positive
- DevOps engineers learn to write Dockerfiles for 4 distinct runtimes
- Each service has unique dependency management (npm, pip, go mod, Maven)
- Different health probe patterns (custom endpoints vs Spring Actuator)
- Real inter-service HTTPS communication with certificate management

### Negative
- Higher initial complexity for developers unfamiliar with all languages
- Each service requires its own CI pipeline stage configuration

## Alternatives Considered

1. **Monoglot (all Node.js):** Rejected — too narrow for DevOps learning
2. **Monolith:** Rejected — does not teach container orchestration patterns
