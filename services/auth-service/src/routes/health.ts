import { Router, Request, Response } from 'express';
import { checkDbHealth } from '../db';

const router = Router();

/**
 * Liveness Probe: Returns 200 if the Node.js process is alive.
 * Kubernetes uses this to restart the container if stuck in a deadlock.
 */
router.get('/live', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'UP',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

/**
 * Readiness Probe: Checks if database dependency is healthy.
 * Kubernetes uses this to decide whether to route traffic to this pod.
 */
router.get('/ready', async (_req: Request, res: Response) => {
  try {
    const dbHealth = await checkDbHealth();
    res.status(200).json({
      status: 'READY',
      checks: {
        database: dbHealth,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    res.status(503).json({
      status: 'NOT_READY',
      checks: {
        database: {
          status: 'disconnected',
          error: err.message,
        },
      },
      timestamp: new Date().toISOString(),
    });
  }
});

export default router;
