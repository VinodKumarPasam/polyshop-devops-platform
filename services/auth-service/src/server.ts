import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import http from 'http';
import https from 'https';
import fs from 'fs';
import path from 'path';
import { config } from './config';
import { initDatabase, pool } from './db';
import healthRoutes from './routes/health';
import authRoutes from './routes/auth';

const app = express();

// Standard middleware
app.use(cors());
app.use(express.json());

// Structured Request Logger for DevOps observability (ELK / FluentBit / Loki ready)
app.use((req: Request, res: Response, next: NextFunction) => {
  const startTime = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const logData = {
      timestamp: new Date().toISOString(),
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      durationMs: duration,
      ip: req.ip,
      protocol: req.protocol,
      secure: req.secure,
    };
    console.log(JSON.stringify(logData));
  });
  next();
});

// Mount Routes
app.use('/health', healthRoutes);
app.use('/api/auth', authRoutes);

// Root fallback
app.get('/', (_req: Request, res: Response) => {
  res.json({
    service: 'auth-service',
    status: 'running',
    version: '1.0.0',
    tls: config.tls.enabled,
  });
});

// Centralized error handler
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[Unhandled Error]', err);
  res.status(500).json({ error: 'Internal Server Error' });
});

let server: http.Server | https.Server;

async function startServer() {
  try {
    // 1. Initialize Database connection & migrations
    await initDatabase();

    // 2. Configure HTTP or HTTPS
    if (config.tls.enabled) {
      const certPath = path.resolve(config.tls.certPath);
      const keyPath = path.resolve(config.tls.keyPath);

      if (!fs.existsSync(certPath) || !fs.existsSync(keyPath)) {
        throw new Error(`TLS enabled but certificate or key not found. Cert: ${certPath}, Key: ${keyPath}`);
      }

      const tlsOptions: https.ServerOptions = {
        key: fs.readFileSync(keyPath),
        cert: fs.readFileSync(certPath),
      };

      if (config.tls.caPath && fs.existsSync(path.resolve(config.tls.caPath))) {
        tlsOptions.ca = fs.readFileSync(path.resolve(config.tls.caPath));
      }

      server = https.createServer(tlsOptions, app);
      server.listen(config.port, '0.0.0.0', () => {
        console.log(`[auth-service] HTTPS server running securely on port ${config.port}`);
      });
    } else {
      server = http.createServer(app);
      server.listen(config.port, '0.0.0.0', () => {
        console.log(`[auth-service] HTTP server running on port ${config.port} (TLS disabled)`);
      });
    }
  } catch (err: any) {
    console.error('[auth-service] Fatal startup error:', err.message);
    process.exit(1);
  }
}

// Graceful Shutdown Handler (Essential for Kubernetes Pod Termination & Docker Stop)
function gracefulShutdown(signal: string) {
  console.log(`[auth-service] Received ${signal}. Starting graceful shutdown...`);
  
  if (server) {
    server.close(async () => {
      console.log('[auth-service] Closed all incoming HTTP/S connections.');
      try {
        await pool.end();
        console.log('[auth-service] Closed PostgreSQL database pool.');
        process.exit(0);
      } catch (err) {
        console.error('[auth-service] Error during database disconnect:', err);
        process.exit(1);
      }
    });

    // Force exit if connections don't close within 10 seconds
    setTimeout(() => {
      console.error('[auth-service] Forcefully shutting down due to timeout.');
      process.exit(1);
    }, 10000);
  } else {
    process.exit(0);
  }
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

startServer();
