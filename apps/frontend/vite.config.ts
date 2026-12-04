import path from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  // Expose the dev server on the LAN so a phone can load it during development.
  server: { host: true },
  build: {
    // Capacitor 8 ships Android WebView (Chrome-derived) and iOS 15+ WKWebView.
    target: ['chrome100', 'safari15'],
    // sql.js (browser fallback for the native SQLite plugin) is a few hundred KB.
    chunkSizeWarningLimit: 1200,
  },
})
