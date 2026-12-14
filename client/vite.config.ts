import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Backend runs separately via `uvicorn app.main:app --port 8000` (see Server/README.md)
      '/api': 'http://127.0.0.1:8000',
    },
  },
  build: {
    // main.py serves the built app from here (Server/frontend)
    outDir: '../frontend',
    emptyOutDir: true,
    // Each page is lazy-loaded (see App.tsx), so the one chunk over the
    // default 500kB warning is the shared framework baseline (React, MUI,
    // emotion, router, react-query, i18next, date-fns) every route needs -
    // not something further splitting shrinks without risking duplicated
    // code across chunks. Raised rather than silenced per-build.
    chunkSizeWarningLimit: 1000,
  },
})
