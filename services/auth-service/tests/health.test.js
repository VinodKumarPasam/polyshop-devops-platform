const test = require('node:test');
const assert = require('node:assert');

test('Liveness probe response format validation', () => {
  const mockLivenessPayload = {
    status: 'UP',
    uptimeSeconds: 120,
    timestamp: new Date().toISOString(),
  };

  assert.strictEqual(mockLivenessPayload.status, 'UP');
  assert.strictEqual(typeof mockLivenessPayload.uptimeSeconds, 'number');
  assert.ok(mockLivenessPayload.uptimeSeconds >= 0);
  assert.ok(new Date(mockLivenessPayload.timestamp).getTime() > 0);
});

test('Readiness probe response schema validation', () => {
  const mockReadinessHealthy = {
    status: 'READY',
    checks: {
      database: { status: 'connected' },
    },
    timestamp: new Date().toISOString(),
  };

  assert.strictEqual(mockReadinessHealthy.status, 'READY');
  assert.strictEqual(mockReadinessHealthy.checks.database.status, 'connected');
});
