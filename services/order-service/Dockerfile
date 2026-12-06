#BASE IMAGE
FROM golang:1.22-alpine AS builder

WORKDIR /src

# Install trusted CA certificates for HTTPS dependency downloads
RUN apk add --no-cache ca-certificates

# Copy go mod and sum files
COPY go.mod go.sum ./

# Download dependencies
RUN go mod download

# Copy the source code
COPY cmd ./cmd
COPY internal ./internal

# Compile a static Linux executable
# Strip debug symbols to reduce binary size
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 \
    go build -trimpath -ldflags="-s -w" \
    -o /out/order-service ./cmd/main.go

# ==========================================
# Stage 2: Minimal runtime image
# ==========================================
FROM scratch AS runtime


COPY --from=builder /etc/ssl/certs/ca-certificates.crt \
    /etc/ssl/certs/ca-certificates.crt
    

COPY --from=builder /out/order-service /order-service

USER 10001:10001

EXPOSE 5003

ENTRYPOINT ["/order-service"]