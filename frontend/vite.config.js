import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_PROXY_TARGET || 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        // Chunks by who needs them. Small libraries that both the app shell and Recharts import (clsx) must live with the shell: left to
        // follow Recharts into its chunk, they made every page, including sign-in, download all of Recharts (about 115 kB gzipped).
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          const from = (names) => names.some((name) => id.includes(`/node_modules/${name}/`));
          if (from(['react', 'react-dom', 'scheduler', 'react-router', 'react-router-dom', '@remix-run/router', 'clsx', 'tailwind-merge', 'class-variance-authority'])) return 'vendor';
          if (from(['framer-motion', 'lucide-react'])) return 'ui';
          if (from(['react-hook-form', 'zod', '@hookform/resolvers'])) return 'forms';
          if (from(['recharts', 'recharts-scale', 'react-smooth', 'victory-vendor', 'decimal.js-light', 'eventemitter3', 'fast-equals', 'tiny-invariant']) || /\/node_modules\/(d3-[^/]+|internmap|lodash[^/]*)\//.test(id)) return 'charts';
          return undefined;
        },
      },
    },
  },
});
