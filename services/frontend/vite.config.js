import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    host: '0.0.0.0',
    proxy: {
      '/api/auth': {
        target: process.env.VITE_AUTH_API || 'https://localhost:5001',
        changeOrigin: true,
        secure: false, // For local self-signed cert in dev mode
      },
      '/api/products': {
        target: process.env.VITE_PRODUCT_API || 'https://localhost:5002',
        changeOrigin: true,
        secure: false,
      },
      '/api/orders': {
        target: process.env.VITE_ORDER_API || 'https://localhost:5003',
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
