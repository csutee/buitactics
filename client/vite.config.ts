import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// A changeOrigin maradjon false: a szerver az Origin és a Host egyezését ellenőrzi.
const target = `http://127.0.0.1:${process.env.SERVER_PORT ?? 3001}`;
export default defineConfig({
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1000 },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target, changeOrigin: false },
      '/ws': { target, ws: true, changeOrigin: false },
    },
  },
});
