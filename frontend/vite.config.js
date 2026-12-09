import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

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
      '/index.html': 'http://localhost:3000',
      '/dashboard.html': 'http://localhost:3000',
      '/library.html': 'http://localhost:3000',
      '/folder.html': 'http://localhost:3000',
      '/folder-notes.html': 'http://localhost:3000',
      '/folder-resources.html': 'http://localhost:3000',
      '/verify-email.html': 'http://localhost:3000',
      '/forgot-password.html': 'http://localhost:3000',
      '/reset-password.html': 'http://localhost:3000',
      '/js': 'http://localhost:3000',
      '/css': 'http://localhost:3000',
      '/images': 'http://localhost:3000',
      '/assets': 'http://localhost:3000',
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
}));
