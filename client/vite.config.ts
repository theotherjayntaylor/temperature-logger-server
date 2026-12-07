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
  },
})
