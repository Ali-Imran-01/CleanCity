import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// During development the React app (port 5173) forwards /api and /uploads to the Express server,
// so the browser only ever talks to one origin and no CORS setup is needed.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.VITE_PROXY_TARGET || 'http://localhost:5000';
  const proxy = {
    '/api': { target, changeOrigin: true },
    '/uploads': { target, changeOrigin: true }
  };

  return {
    plugins: [react()],
    server: { port: 5173, proxy },
    preview: { port: 4173, proxy },
    build: { outDir: 'dist', chunkSizeWarningLimit: 800 }
  };
});
