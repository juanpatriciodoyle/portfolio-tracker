import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // The sea game's people in clay, sculpted by scripts/sculpt-people.mjs.
  assetsInclude: ['**/clay.bin'],
  server: {
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:3000',
        changeOrigin: true,
        secure: false,
      }
    }
  },
  test: {
    environment: 'happy-dom',
    globals: true,
  }
})
