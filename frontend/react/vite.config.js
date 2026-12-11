import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Remove a path from this list when its page migrates to React, otherwise dev mode proxies to Express and serves a stale built page.
const LEGACY_PROXY_PATHS = [
  '/index.html',
  '/folder.html',
  '/folder-notes.html',
  '/folder-resources.html',
  '/js',
  '/css',
  '/images',
  '/assets',
];

const legacyProxyConfig = Object.fromEntries(
  LEGACY_PROXY_PATHS.map((p) => [p, 'http://localhost:3000'])
);

export default defineConfig(({ command }) => ({
  plugins: [react()],
  base: command === 'build' ? '/react-app/' : '/',
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: false,
      },
      ...legacyProxyConfig,
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
}));
