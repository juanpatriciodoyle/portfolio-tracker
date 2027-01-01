import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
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
    testTimeout: 20_000,
    hookTimeout: 20_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/__tests__/**',
        'src/test/**',
        'src/contracts/**',
        'src/components/login/sea/{stage,water,lens,sky,porthole}.ts',
        'src/components/login/sea/models/**',
      ],
      thresholds: { lines: 95, statements: 95, branches: 91, functions: 94 },
    },
  }
})
