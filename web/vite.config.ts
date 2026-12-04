import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': { target: 'http://127.0.0.1:' + (process.env.KEN_API_PORT || 8787), changeOrigin: false }
    },
    port: 5173,
    strictPort: false
  }
});
