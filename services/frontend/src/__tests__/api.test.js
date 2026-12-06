import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from '../api.js';

test('register sends the expected auth request', async () => {
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return { json: async () => ({ token: 'test-token' }) };
  };

  const result = await api.register('Ada', 'ada@example.com', 'password');

  assert.equal(request.url, '/api/auth/register');
  assert.equal(request.options.method, 'POST');
  assert.deepEqual(JSON.parse(request.options.body), {
    name: 'Ada', email: 'ada@example.com', password: 'password',
  });
  assert.equal(result.token, 'test-token');
});

test('placeOrder forwards the token and items to the order service', async () => {
  let request;
  globalThis.localStorage = { getItem: (key) => key === 'token' ? 'jwt-test' : null };
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return { json: async () => ({ id: 12 }) };
  };

  const items = [{ product_id: 'abc123', quantity: 2 }];
  const result = await api.placeOrder(items);

  assert.equal(request.url, '/api/orders');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers.Authorization, 'Bearer jwt-test');
  assert.deepEqual(JSON.parse(request.options.body), { items });
  assert.equal(result.id, 12);
});

test('getProducts uses the catalog endpoint', async () => {
  let requestedUrl;
  globalThis.fetch = async (url) => {
    requestedUrl = url;
    return { json: async () => [] };
  };

  const products = await api.getProducts();

  assert.equal(requestedUrl, '/api/products');
  assert.deepEqual(products, []);
});
