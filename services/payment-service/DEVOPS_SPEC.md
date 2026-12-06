# DevOps Specification: `payment-service`

This document provides the complete technical handover for DevOps engineers to containerize, orchestrate, test, and automate the `payment-service`.

---

## 1. Service Profile & Runtime

| Property | Value |
| :--- | :--- |
| **Service Name** | `payment-service` |
| **Language Runtime** | Java 21 (LTS) or Java 17 (Eclipse Temurin / OpenJDK) |
| **Framework** | Spring Boot 3.3.4 (Jakarta EE 10) |
| **Build Tool** | Apache Maven 3.9+ |
| **Build Target** | Executable Spring Boot Fat JAR (`target/payment-service-1.0.0.jar`) |
| **Target Port** | `5004` (configurable via `PORT` or `server.port`) |
| **Supported Protocols** | HTTPS (production) / HTTP (dev) |
| **Process Model** | Single multi-threaded JVM process with container-aware ergonomics |

---

## 2. Build, Test & Compilation Instructions (For CI/CD & Dockerfile)

### 2.1 Dependencies Download / Cache Layer:
```bash
# In multi-stage Dockerfile or CI agent:
mvn dependency:go-offline -B
```

### 2.2 Running Unit & Integration Tests:
```bash
mvn test
```
*Note: Test results are generated in `target/surefire-reports/`. In CI pipelines (Jenkins/GitHub Actions), archive JUnit test XML reports for test trends and coverage.*

### 2.3 Compilation & Packaging (Production JAR):
```bash
# Build fat JAR skipping unit tests (tests are run in dedicated test stage)
mvn clean package -DskipTests -B
```
*Output artifact:* `target/payment-service-1.0.0.jar`

### 2.4 Production Runtime Command:
```bash
java -XX:+UseContainerSupport \
     -XX:MaxRAMPercentage=75.0 \
     -XX:InitialRAMPercentage=50.0 \
     -Djava.security.egd=file:/dev/./urandom \
     -jar target/payment-service-1.0.0.jar
```
*Key JVM Flags for Containers:*
- `-XX:+UseContainerSupport`: Instructs JVM to respect cgroup memory and CPU limits defined in Docker/Kubernetes.
- `-XX:MaxRAMPercentage=75.0`: Allocates 75% of the container memory limit to JVM heap, leaving 25% for Metaspace, threads, and OS buffers.
- `-Djava.security.egd=file:/dev/./urandom`: Prevents blocking on entropy generation during TLS and cryptographic operations.

---

## 3. Configuration & Environment Variables Matrix

| Variable Name | Required? | Default | Sensitive? | Purpose / Kubernetes Source |
| :--- | :--- | :--- | :--- | :--- |
| `PORT` | No | `5004` | No | Listening port (`ConfigMap`) |
| `SPRING_PROFILES_ACTIVE` | No | `dev` | No | Active profile: `dev` (H2 DB) or `prod` (PostgreSQL) (`ConfigMap`) |
| `DB_HOST` | In prod: **Yes** | `localhost` | No | PostgreSQL host (`payment-db` in Docker/K8s) |
| `DB_PORT` | No | `5432` | No | PostgreSQL port |
| `DB_NAME` | In prod: **Yes** | `payment_db` | No | Database name |
| `DB_USER` | In prod: **Yes** | `payment_user` | No | Database user |
| `DB_PASSWORD` | In prod: **Yes** | - | **YES** | Database password (`Secret` / AWS Secrets Manager) |
| `PAYMENT_GATEWAY_PROVIDER`| No | `mock` | No | Payment gateway provider |
| `PAYMENT_GATEWAY_TIMEOUT` | No | `5` | No | Gateway timeout in seconds |
| `TLS_ENABLED` | No | `false` | No | Set to `true` to enable TLS/HTTPS |
| `TLS_KEYSTORE_PATH` | If TLS: **Yes** | `classpath:keystore.p12` | No | Path to PKCS12 / JKS keystore |
| `TLS_KEYSTORE_PASSWORD` | If TLS: **Yes**| `changeit` | **YES** | Keystore password (`Secret`) |

---

## 4. Container Health Probes (Docker & Kubernetes)

The service exposes both custom lightweight health probes and native Spring Boot Actuator probes:

| Probe Type | Endpoint | Expected Status | Purpose |
| :--- | :--- | :--- | :--- |
| **Liveness** | `GET /health/live` or `GET /actuator/health/liveness` | `200 OK` (`{"status":"UP"}`) | Detects if JVM process is alive; K8s restarts pod if this fails. |
| **Readiness**| `GET /health/ready` or `GET /actuator/health/readiness` | `200 OK` (`{"status":"READY"}`) | Verifies DB connectivity and internal state before sending traffic. |
| **Metrics**  | `GET /actuator/prometheus` | `200 OK` | Prometheus scrape endpoint for JVM heap, GC, and HTTP latency. |

### Kubernetes Probe Snippet:
```yaml
livenessProbe:
  httpGet:
    path: /actuator/health/liveness
    port: 5004
  initialDelaySeconds: 20
  periodSeconds: 10
  timeoutSeconds: 3
  failureThreshold: 3
readinessProbe:
  httpGet:
    path: /actuator/health/readiness
    port: 5004
  initialDelaySeconds: 15
  periodSeconds: 10
  timeoutSeconds: 3
  failureThreshold: 2
```

---

## 5. API Endpoints Contract

| Method | Endpoint | Description | Request Body | Response Status |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/` | Service health metadata | None | `200 OK` |
| `POST`| `/api/payments/process` | Authorizes & settles payment | `{"orderId":1,"userId":1,"amount":99.99,"currency":"USD","paymentMethod":"CREDIT_CARD"}` | `201 Created` |
| `GET` | `/api/payments/{transactionId}` | Query transaction status | None | `200 OK` |
| `GET` | `/api/payments/order/{orderId}` | List payments for an order | None | `200 OK` |
| `POST`| `/api/payments/refund` | Issues refund | `{"transactionId":"TXN-123","amount":99.99,"reason":"Return"}` | `200 OK` |

---

## 6. Containerization & Architecture Recommendations (For You to Build)

1. **Multi-Stage Build Pattern:**
   - **Stage 1 (Builder):** Use `maven:3.9-eclipse-temurin-21-alpine` to download dependencies and run `mvn clean package -DskipTests`.
   - **Stage 2 (Runtime):** Use minimal `eclipse-temurin:21-jre-alpine` (or `distroless/java21-debian12`).
2. **Security & Non-Root User:**
   - Create a dedicated non-root system group and user (e.g. `addgroup -S appgroup && adduser -S appuser -G appgroup`, UID 10001).
   - Never run Java applications inside containers as `root`.
3. **Layered JAR Optimization:**
   - Spring Boot supports `java -Djarmode=layertools -jar target/app.jar extract` to separate `dependencies`, `spring-boot-loader`, and `application` code into separate Docker image layers for ultra-fast incremental rebuilds!
4. **Recommended Resource Allocation:**
   - **Requests:** CPU `250m`, Memory `512Mi`
   - **Limits:** CPU `1000m`, Memory `1024Mi`
