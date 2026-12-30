import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

function localOnly(dev = false) {
  return {
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self' 'wasm-unsafe-eval'" + (dev ? " 'unsafe-inline'" : ''),
      "connect-src 'self' blob:" + (dev ? ' ws://localhost:5173' : ''),
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "media-src 'self' blob:",
      "worker-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
    'Permissions-Policy': 'camera=(self), microphone=()',
  }
}

export default defineConfig({
  base: './',
  plugins: [react()],
  server: { host: 'localhost', port: 5173, strictPort: true, headers: localOnly(true) },
  preview: { host: 'localhost', port: 4173, strictPort: true, headers: localOnly() },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.endsWith('/three/build/three.core.js')) return 'three-core'
          if (id.includes('/node_modules/three/')) return 'three-renderer'
          if (id.includes('/node_modules/@mediapipe/')) return 'mediapipe'
        },
      },
    },
  },
})
