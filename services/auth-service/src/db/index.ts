import { Pool } from 'pg';
import { config } from '../config';

export const pool = new Pool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  ssl: config.db.ssl ? { rejectUnauthorized: false } : false,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('[Database Pool Error]: Unexpected error on idle client', err);
});

/**
 * Auto-retry database connection on startup with exponential backoff.
 * Essential for container environments where DB starts alongside the app.
 */
export async function initDatabase(maxRetries = 10, delayMs = 2000): Promise<void> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`[Database] Attempting connection (${attempt}/${maxRetries}) to ${config.db.host}:${config.db.port}...`);
      const client = await pool.connect();
      
      // Auto-migrate: Create users table if not exists
      await client.query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          name VARCHAR(100) NOT NULL,
          email VARCHAR(255) UNIQUE NOT NULL,
          password_hash VARCHAR(255) NOT NULL,
          role VARCHAR(50) DEFAULT 'customer',
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        );
      `);
      
      client.release();
      console.log('[Database] Connected successfully and schema migrated.');
      return;
    } catch (err: any) {
      console.warn(`[Database] Connection failed: ${err.message}. Retrying in ${delayMs / 1000}s...`);
      if (attempt === maxRetries) {
        throw new Error(`Failed to connect to database after ${maxRetries} attempts`);
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      delayMs = Math.min(delayMs * 1.5, 10000); // Backoff capped at 10s
    }
  }
}

/**
 * Health check ping for readiness probe
 */
export async function checkDbHealth(): Promise<{ status: string; latencyMs: number }> {
  const start = Date.now();
  await pool.query('SELECT 1');
  const latencyMs = Date.now() - start;
  return { status: 'connected', latencyMs };
}
