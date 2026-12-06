import React, { useState, useEffect } from 'react';
import { api } from './api';

export default function App() {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('token') || '');
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [cart, setCart] = useState([]);
  const [message, setMessage] = useState({ type: '', text: '' });

  // Auth Form State
  const [authMode, setAuthMode] = useState('login'); // 'login' or 'register'
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' });

  useEffect(() => {
    fetchProducts();
    if (token) {
      fetchUserProfile();
      fetchOrders();
    }
  }, [token]);

  const fetchProducts = async () => {
    try {
      const data = await api.getProducts();
      if (Array.isArray(data)) setProducts(data);
    } catch (err) {
      console.error('Failed to load products', err);
    }
  };

  const fetchUserProfile = async () => {
    try {
      const data = await api.getProfile();
      if (data.user) setUser(data.user);
      else handleLogout();
    } catch {
      handleLogout();
    }
  };

  const fetchOrders = async () => {
    try {
      const data = await api.getOrders();
      if (Array.isArray(data)) setOrders(data);
    } catch (err) {
      console.error('Failed to load orders', err);
    }
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });
    try {
      let res;
      if (authMode === 'register') {
        res = await api.register(authForm.name, authForm.email, authForm.password);
      } else {
        res = await api.login(authForm.email, authForm.password);
      }

      if (res.token) {
        localStorage.setItem('token', res.token);
        setToken(res.token);
        setUser(res.user);
        setMessage({ type: 'success', text: `Welcome, ${res.user.name}!` });
      } else {
        setMessage({ type: 'error', text: res.error || 'Authentication failed' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Network error communicating with auth-service' });
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    setToken('');
    setUser(null);
    setOrders([]);
    setMessage({ type: 'info', text: 'Logged out successfully' });
  };

  const addToCart = (product) => {
    const existing = cart.find((item) => item.product_id === product.id);
    if (existing) {
      setCart(cart.map((item) => item.product_id === product.id ? { ...item, quantity: item.quantity + 1 } : item));
    } else {
      setCart([...cart, { product_id: product.id, name: product.name, price: product.price, quantity: 1 }]);
    }
  };

  const handleCheckout = async () => {
    if (!token) {
      setMessage({ type: 'error', text: 'Please log in to place an order' });
      return;
    }
    if (cart.length === 0) return;

    setMessage({ type: 'info', text: 'Processing order across microservices over HTTPS...' });
    try {
      const items = cart.map((c) => ({
        product_id: c.product_id,
        quantity: c.quantity,
        price: c.price,
      }));

      const res = await api.placeOrder(items);
      if (res.order_id) {
        setMessage({ type: 'success', text: `Order #${res.order_id} placed successfully! Status: ${res.status}` });
        setCart([]);
        fetchOrders();
        fetchProducts(); // Refresh stock
      } else {
        setMessage({ type: 'error', text: res.error || res.details || 'Order failed' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Failed to communicate with order-service' });
    }
  };

  const cartTotal = cart.reduce((acc, item) => acc + item.price * item.quantity, 0);

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '24px' }}>
      {/* Header */}
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #334155', paddingBottom: '16px', marginBottom: '24px' }}>
        <div>
          <h1 style={{ fontSize: '28px', fontWeight: 'bold', color: '#38bdf8' }}>☁️ ShopCloud Microservices</h1>
          <p style={{ fontSize: '14px', color: '#94a3b8' }}>DevOps Polyglot Architecture (Node.js + Python + Go + React + PostgreSQL + MongoDB + Redis)</p>
        </div>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          {user ? (
            <div style={{ textAlign: 'right' }}>
              <span style={{ fontSize: '14px', color: '#e2e8f0', display: 'block' }}>Logged in as: <strong>{user.name}</strong></span>
              <span style={{ fontSize: '12px', color: '#10b981', display: 'block' }}>Role: {user.role} | ID: {user.id}</span>
              <button onClick={handleLogout} style={{ marginTop: '6px', background: '#ef4444', color: '#fff', border: 'none', padding: '4px 12px', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}>Logout</button>
            </div>
          ) : (
            <span style={{ fontSize: '13px', background: '#1e293b', padding: '6px 12px', borderRadius: '6px', border: '1px solid #475569' }}>Guest Mode</span>
          )}
        </div>
      </header>

      {/* Notifications */}
      {message.text && (
        <div style={{
          padding: '12px 16px',
          borderRadius: '8px',
          marginBottom: '20px',
          backgroundColor: message.type === 'error' ? '#991b1b' : message.type === 'success' ? '#065f46' : '#1e3a8a',
          color: '#ffffff',
          fontWeight: '500',
        }}>
          {message.text}
        </div>
      )}

      {/* Main Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '24px' }}>
        {/* Left Column: Product Catalog & Orders */}
        <div>
          <h2 style={{ fontSize: '20px', marginBottom: '16px', color: '#f1f5f9' }}>📦 Product Catalog (from Python FastAPI / MongoDB)</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '16px', marginBottom: '32px' }}>
            {products.map((p) => (
              <div key={p.id} style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '8px', padding: '16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <span style={{ fontSize: '11px', background: '#0284c7', color: '#fff', padding: '2px 8px', borderRadius: '4px' }}>{p.category}</span>
                  <h3 style={{ fontSize: '16px', margin: '8px 0', color: '#f8fafc' }}>{p.name}</h3>
                  <p style={{ fontSize: '13px', color: '#94a3b8', marginBottom: '12px' }}>{p.description}</p>
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <span style={{ fontSize: '18px', fontWeight: 'bold', color: '#38bdf8' }}>${p.price.toFixed(2)}</span>
                    <span style={{ fontSize: '12px', color: p.stock > 0 ? '#10b981' : '#ef4444' }}>Stock: {p.stock}</span>
                  </div>
                  <button
                    onClick={() => addToCart(p)}
                    disabled={p.stock <= 0}
                    style={{
                      width: '100%',
                      background: p.stock > 0 ? '#2563eb' : '#475569',
                      color: '#fff',
                      border: 'none',
                      padding: '8px 12px',
                      borderRadius: '6px',
                      cursor: p.stock > 0 ? 'pointer' : 'not-allowed',
                      fontWeight: '500',
                    }}
                  >
                    {p.stock > 0 ? '+ Add to Cart' : 'Out of Stock'}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Order History */}
          {user && (
            <div>
              <h2 style={{ fontSize: '20px', marginBottom: '16px', color: '#f1f5f9' }}>📋 Order History (from Go Gin / PostgreSQL)</h2>
              {orders.length === 0 ? (
                <p style={{ color: '#94a3b8', fontSize: '14px' }}>No orders placed yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {orders.map((o) => (
                    <div key={o.id} style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '6px', padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <strong>Order #{o.id}</strong>
                        <span style={{ marginLeft: '12px', fontSize: '12px', color: '#94a3b8' }}>{new Date(o.created_at).toLocaleString()}</span>
                      </div>
                      <div>
                        <span style={{ marginRight: '16px', color: '#38bdf8', fontWeight: 'bold' }}>${parseFloat(o.total_amount).toFixed(2)}</span>
                        <span style={{ background: '#059669', color: '#fff', fontSize: '11px', padding: '2px 8px', borderRadius: '4px' }}>{o.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Authentication & Cart */}
        <div>
          {/* Auth Card */}
          {!user && (
            <div style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '8px', padding: '20px', marginBottom: '24px' }}>
              <div style={{ display: 'flex', borderBottom: '1px solid #334155', marginBottom: '16px' }}>
                <button
                  onClick={() => setAuthMode('login')}
                  style={{ flex: 1, padding: '8px', background: 'transparent', border: 'none', borderBottom: authMode === 'login' ? '2px solid #38bdf8' : 'none', color: authMode === 'login' ? '#38bdf8' : '#94a3b8', cursor: 'pointer', fontWeight: '600' }}
                >
                  Login
                </button>
                <button
                  onClick={() => setAuthMode('register')}
                  style={{ flex: 1, padding: '8px', background: 'transparent', border: 'none', borderBottom: authMode === 'register' ? '2px solid #38bdf8' : 'none', color: authMode === 'register' ? '#38bdf8' : '#94a3b8', cursor: 'pointer', fontWeight: '600' }}
                >
                  Register
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {authMode === 'register' && (
                  <div>
                    <label style={{ fontSize: '12px', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>Full Name</label>
                    <input
                      type="text"
                      required
                      value={authForm.name}
                      onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: '4px', border: '1px solid #475569', background: '#0f172a', color: '#fff' }}
                      placeholder="Jane Doe"
                    />
                  </div>
                )}
                <div>
                  <label style={{ fontSize: '12px', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>Email Address</label>
                  <input
                    type="email"
                    required
                    value={authForm.email}
                    onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '4px', border: '1px solid #475569', background: '#0f172a', color: '#fff' }}
                    placeholder="devops@shopcloud.com"
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>Password</label>
                  <input
                    type="password"
                    required
                    value={authForm.password}
                    onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '4px', border: '1px solid #475569', background: '#0f172a', color: '#fff' }}
                    placeholder="••••••••"
                  />
                </div>
                <button
                  type="submit"
                  style={{ marginTop: '8px', background: '#0284c7', color: '#fff', border: 'none', padding: '10px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}
                >
                  {authMode === 'login' ? 'Sign In' : 'Create Account'}
                </button>
              </form>
            </div>
          )}

          {/* Cart Card */}
          <div style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '8px', padding: '20px' }}>
            <h3 style={{ fontSize: '18px', marginBottom: '16px', color: '#f8fafc' }}>🛒 Shopping Cart</h3>
            {cart.length === 0 ? (
              <p style={{ color: '#94a3b8', fontSize: '13px' }}>Your cart is empty.</p>
            ) : (
              <div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                  {cart.map((item) => (
                    <div key={item.product_id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', borderBottom: '1px solid #334155', paddingBottom: '8px' }}>
                      <div>
                        <span>{item.name}</span>
                        <div style={{ color: '#94a3b8', fontSize: '11px' }}>Qty: {item.quantity} × ${item.price.toFixed(2)}</div>
                      </div>
                      <span style={{ fontWeight: 'bold', color: '#38bdf8' }}>${(item.price * item.quantity).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '16px', fontWeight: 'bold', marginBottom: '16px' }}>
                  <span>Total:</span>
                  <span style={{ color: '#38bdf8' }}>${cartTotal.toFixed(2)}</span>
                </div>
                <button
                  onClick={handleCheckout}
                  style={{
                    width: '100%',
                    background: '#10b981',
                    color: '#fff',
                    border: 'none',
                    padding: '12px',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontWeight: 'bold',
                    fontSize: '14px',
                  }}
                >
                  Place Order (HTTPS)
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
