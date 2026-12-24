import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const ENV_FILES = ['.env', '.env.local', '.env.production', '.env.production.local'];
const hasClientEnv = ENV_FILES.some((file) => fs.existsSync(path.join(__dirname, file)));
const hasRootEnv = ENV_FILES.some((file) => fs.existsSync(path.join(rootDir, file)));
const resolvedEnvDir = hasClientEnv ? __dirname : hasRootEnv ? rootDir : __dirname;

// https://vitejs.dev/config/
export default defineConfig({
  root: './',
  envDir: resolvedEnvDir,
  plugins: [react()],
  build: {
    outDir: './dist',
    rollupOptions: {
      output: {
        manualChunks: {
          'firebase-bundle': ['firebase/app', 'firebase/auth', 'firebase/firestore'],
          'react-router-bundle': ['react-router-dom'],
        },
      },
    },
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
  },
});
