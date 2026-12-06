#!/usr/bin/env bash
# =============================================================================
# ShopCloud: Unified Test Runner for All Microservices
# Usage: ./scripts/run-all-tests.sh
# Purpose: Runs unit tests for every service. Used in CI pipelines.
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

failed=0
total=0

run_test() {
    local name="$1"
    local dir="$2"
    local cmd="$3"
    total=$((total + 1))

    echo ""
    echo -e "${YELLOW}━━━ Testing: $name ━━━${NC}"

    if (cd "$dir" && eval "$cmd"); then
        echo -e "${GREEN}  ✓ $name: ALL TESTS PASSED${NC}"
    else
        echo -e "${RED}  ✗ $name: TESTS FAILED${NC}"
        failed=$((failed + 1))
    fi
}

echo "===================================================="
echo " ShopCloud: Running All Unit Tests"
echo " Timestamp: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "===================================================="

# Auth Service (Node.js / TypeScript)
run_test "auth-service" "$PROJECT_ROOT/services/auth-service" "npm test"

# Product Service (Python / FastAPI)
run_test "product-service" "$PROJECT_ROOT/services/product-service" "python -m pytest tests/ -v --tb=short"

# Order Service (Go / Gin)
run_test "order-service" "$PROJECT_ROOT/services/order-service" "go test -v ./..."

# Payment Service (Java / Spring Boot)
run_test "payment-service" "$PROJECT_ROOT/services/payment-service" "mvn test -B -q"

# Frontend (React / Vite)
run_test "frontend" "$PROJECT_ROOT/services/frontend" "npm test"

echo ""
echo "===================================================="
if [ $failed -eq 0 ]; then
    echo -e "${GREEN} Result: ALL $total services passed their tests!${NC}"
    exit 0
else
    echo -e "${RED} Result: $failed/$total services FAILED tests${NC}"
    exit 1
fi
