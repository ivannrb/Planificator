import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' para que funcione igual en GitHub Pages (subcarpeta) y como artefacto de Claude
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
