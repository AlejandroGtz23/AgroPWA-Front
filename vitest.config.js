import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['tests/ui/**/*.test.jsx'],
    setupFiles: ['tests/ui/setup.js'],
    restoreMocks: true,
  },
  coverage: {
    provider: 'v8',
    all: true,
    include: ['src/**/*.{js,jsx}'],
    exclude: ['src/main.jsx', 'src/pwa/registerPwa.js', 'src/**/*.css'],
    reporter: ['lcov', 'text'],
    reportsDirectory: 'coverage-ui',
  },
})
