-- =============================================================================
-- Auth Service Database Initialization Script
-- Executed automatically by PostgreSQL Docker entrypoint (/docker-entrypoint-initdb.d/)
-- =============================================================================

-- Create dedicated database (if not already created via POSTGRES_DB env var)
-- CREATE DATABASE auth_db;

-- Switch to auth_db context (handled by POSTGRES_DB in Docker)

-- Users table: Core identity store
CREATE TABLE IF NOT EXISTS users (
    id              SERIAL PRIMARY KEY,
    name            VARCHAR(100) NOT NULL,
    email           VARCHAR(255) UNIQUE NOT NULL,
    password_hash   VARCHAR(255) NOT NULL,
    role            VARCHAR(50) DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
    is_active       BOOLEAN DEFAULT true,
    last_login_at   TIMESTAMP WITH TIME ZONE,
    created_at      TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Performance index on email lookups (used in every login/register call)
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);

-- Audit log table: Tracks login attempts for security compliance
CREATE TABLE IF NOT EXISTS audit_log (
    id              SERIAL PRIMARY KEY,
    user_id         INT REFERENCES users(id) ON DELETE SET NULL,
    action          VARCHAR(50) NOT NULL,
    ip_address      INET,
    user_agent      TEXT,
    success         BOOLEAN NOT NULL DEFAULT true,
    created_at      TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_audit_log_user_id ON audit_log (user_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON audit_log (created_at DESC);

-- Seed a default admin user (password: admin123 bcrypt hashed)
-- In production, this seed is NEVER used; admin accounts are provisioned via IAM
INSERT INTO users (name, email, password_hash, role) VALUES
    ('Admin User', 'admin@shopcloud.local', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'admin')
ON CONFLICT (email) DO NOTHING;
