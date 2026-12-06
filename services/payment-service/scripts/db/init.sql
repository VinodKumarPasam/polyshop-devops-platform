-- =============================================================================
-- Payment Service Database Initialization Script
-- Executed automatically by PostgreSQL Docker entrypoint (/docker-entrypoint-initdb.d/)
-- NOTE: In dev profile, Spring Boot uses embedded H2 with JPA ddl-auto=update.
--       This script is used in production (profile=prod) with PostgreSQL.
-- =============================================================================

-- Payment transactions table
CREATE TABLE IF NOT EXISTS payment_transactions (
    id                  SERIAL PRIMARY KEY,
    transaction_id      VARCHAR(100) UNIQUE NOT NULL,
    order_id            BIGINT NOT NULL,
    user_id             BIGINT NOT NULL,
    amount              NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    currency            VARCHAR(3) NOT NULL DEFAULT 'USD',
    status              VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                        CHECK (status IN ('PENDING', 'AUTHORIZED', 'SETTLED', 'FAILED', 'REFUNDED')),
    payment_method      VARCHAR(50) NOT NULL,
    idempotency_key     VARCHAR(255) UNIQUE,
    authorization_code  VARCHAR(100),
    failure_reason      TEXT,
    created_at          TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_payment_txn_order_id ON payment_transactions (order_id);
CREATE INDEX IF NOT EXISTS idx_payment_txn_user_id ON payment_transactions (user_id);
CREATE INDEX IF NOT EXISTS idx_payment_txn_status ON payment_transactions (status);
CREATE INDEX IF NOT EXISTS idx_payment_txn_idemp ON payment_transactions (idempotency_key);
CREATE INDEX IF NOT EXISTS idx_payment_txn_created_at ON payment_transactions (created_at DESC);

-- Refund tracking table
CREATE TABLE IF NOT EXISTS refunds (
    id                  SERIAL PRIMARY KEY,
    refund_id           VARCHAR(100) UNIQUE NOT NULL,
    transaction_id      VARCHAR(100) NOT NULL REFERENCES payment_transactions(transaction_id),
    amount              NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    reason              TEXT,
    status              VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                        CHECK (status IN ('PENDING', 'PROCESSED', 'FAILED')),
    created_at          TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_refunds_txn_id ON refunds (transaction_id);
