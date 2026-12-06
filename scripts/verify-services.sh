#!/usr/bin/env bash
# =============================================================================
# ShopCloud: Service Health Verification Script
# Usage: ./scripts/verify-services.sh
# Purpose: Validates all microservices are running and healthy after deployment.
#          Used in CI/CD pipelines post-deployment smoke tests.
# =============================================================================
set -euo pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

BASE_URL=${BASE_URL:-"http://localhost"}
MAX_RETRIES=${MAX_RETRIES:-5}
RETRY_DELAY=${RETRY_DELAY:-3}

SERVICES=(
    "auth-service|${AUTH_URL:-https://localhost:5001}/health/live"
    "product-service|${PRODUCT_URL:-https://localhost:5002}/health/live"
    "order-service|${ORDER_URL:-https://localhost:5003}/health/live"
    "payment-service|${PAYMENT_URL:-http://localhost:5004}/health/live"
    "frontend|${FRONTEND_URL:-http://localhost:80}/health/live"
)

failed=0
total=${#SERVICES[@]}

echo "===================================================="
echo " ShopCloud Service Health Verification"
echo " Timestamp: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "===================================================="
echo ""

for svc in "${SERVICES[@]}"; do
    IFS='|' read -r name url <<< "$svc"
    status="FAIL"

    for attempt in $(seq 1 $MAX_RETRIES); do
        http_code=$(curl -sk -o /dev/null -w "%{http_code}" --connect-timeout 5 "$url" 2>/dev/null || echo "000")
        if [ "$http_code" = "200" ]; then
            status="OK"
            break
        fi
        if [ "$attempt" -lt "$MAX_RETRIES" ]; then
            sleep "$RETRY_DELAY"
        fi
    done

    if [ "$status" = "OK" ]; then
        printf "  ${GREEN}✓${NC} %-20s %s\n" "$name" "$url"
    else
        printf "  ${RED}✗${NC} %-20s %s (HTTP: %s)\n" "$name" "$url" "$http_code"
        failed=$((failed + 1))
    fi
done

echo ""
echo "===================================================="
if [ $failed -eq 0 ]; then
    echo -e " ${GREEN}Result: ALL $total services are healthy!${NC}"
    exit 0
else
    echo -e " ${RED}Result: $failed/$total services FAILED health checks${NC}"
    exit 1
fi
