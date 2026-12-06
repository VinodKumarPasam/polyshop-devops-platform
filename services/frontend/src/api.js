// API Client for ShopCloud Microservices

const getAuthHeaders = () => {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

export const api = {
  // Auth Service
  async register(name, email, password) {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });
    return res.json();
  },

  async login(email, password) {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    return res.json();
  },

  async getProfile() {
    const res = await fetch('/api/auth/me', {
      headers: getAuthHeaders(),
    });
    return res.json();
  },

  // Product Service
  async getProducts() {
    const res = await fetch('/api/products');
    return res.json();
  },

  // Order Service
  async placeOrder(items) {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ items }),
    });
    return res.json();
  },

  async getOrders() {
    const res = await fetch('/api/orders', {
      headers: getAuthHeaders(),
    });
    return res.json();
  },

  // Payment Service
  async getPayment(transactionId) {
    const res = await fetch(`/api/payments/${transactionId}`, {
      headers: getAuthHeaders(),
    });
    return res.json();
  },


  // Health Checks
  async checkHealth(serviceUrl) {
    try {
      const res = await fetch(`${serviceUrl}/health/live`);
      return res.ok;
    } catch {
      return false;
    }
  },
};
