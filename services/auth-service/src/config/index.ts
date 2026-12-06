import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

// Load .env if present
dotenv.config();

/**
 * Helper to read configuration values:
 * 1. Checks if a file path env var exists (e.g. DB_PASSWORD_FILE) to support Docker/K8s secret mounts
 * 2. Falls back to standard env var (e.g. DB_PASSWORD)
 * 3. Falls back to defaultValue
 */
function readConfig(envKey: string, defaultValue: string = ''): string {
  const fileKey = `${envKey}_FILE`;
  if (process.env[fileKey] && fs.existsSync(process.env[fileKey]!)) {
    try {
      return fs.readFileSync(process.env[fileKey]!, 'utf-8').trim();
    } catch (err) {
      console.warn(`[Config] Failed to read secret file from ${process.env[fileKey]}, falling back to env var`);
    }
  }
  return process.env[envKey] ?? defaultValue;
}

export const config = {
  port: parseInt(readConfig('PORT', '5001'), 10),
  nodeEnv: readConfig('NODE_ENV', 'development'),
  logLevel: readConfig('LOG_LEVEL', 'info'),

  db: {
    host: readConfig('DB_HOST', 'localhost'),
    port: parseInt(readConfig('DB_PORT', '5432'), 10),
    user: readConfig('DB_USER', 'auth_user'),
    password: readConfig('DB_PASSWORD', 'auth_secure_pass'),
    database: readConfig('DB_NAME', 'auth_db'),
    ssl: readConfig('DB_SSL', 'false') === 'true',
  },

  jwt: {
    secret: readConfig('JWT_SECRET', 'dev_jwt_secret_change_in_production'),
    expiresIn: readConfig('JWT_EXPIRES_IN', '24h'),
  },

  tls: {
    enabled: readConfig('TLS_ENABLED', 'false') === 'true',
    certPath: readConfig('TLS_CERT_PATH', ''),
    keyPath: readConfig('TLS_KEY_PATH', ''),
    caPath: readConfig('CA_CERT_PATH', ''),
  },
};
