import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5174 },
  build: {
    // Parent app is for low-end phones on weak data: keep the budget tight.
    // CI enforces ~170 KB gzipped initial JS (check:bundle-budget).
    chunkSizeWarningLimit: 170,
  },
});
