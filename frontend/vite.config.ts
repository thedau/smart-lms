import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({mode}) => ({
  plugins: [react()],
  server: { port: 5173, strictPort: true, proxy: { '/api': { target: loadEnv(mode,'.','VITE_').VITE_API_PROXY || 'http://127.0.0.1:3000', changeOrigin: true } } },
  build: { outDir: 'dist', manifest:true },
}));
