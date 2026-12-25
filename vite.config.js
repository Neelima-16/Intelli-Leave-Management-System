import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const proxyTarget = env.VITE_PROXY_TARGET || 'http://localhost:8080';

  return {
    envPrefix: ['VITE_', 'mockmode', 'MOCK_MODE'],
    plugins: [react()],
    server: {
      host: true,
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true,
          ws: true,
        },
      },
    },
    preview: {
      host: true,
      port: 4173,
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'react-vendor',
                test: /node_modules\/(react|react-dom|react-router|react-router-dom)\//,
                priority: 20,
              },
              {
                name: 'xlsx-vendor',
                test: /node_modules\/xlsx\//,
                priority: 20,
              },
              {
                name: 'icons-vendor',
                test: /node_modules\/lucide-react\//,
                priority: 15,
              },
            ],
          },
        },
      },
    },
  };
});
