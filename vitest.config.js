import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['tests/ui/**/*.test.jsx'],
    setupFiles: ['tests/ui/setup.js'],
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      // Vitest mide la capa visual y los hooks; la lógica .js la mide c8 (npm run test:coverage:unit).
      // Así un mismo archivo no llega a SonarCloud con dos numeraciones de ramas distintas.
      include: ['src/**/*.jsx', 'src/hooks/**/*.js'],
      exclude: ['src/main.jsx', 'src/pwa/registerPwa.js', 'src/**/*.css'],
      reporter: ['lcov', 'text'],
      reportsDirectory: 'coverage-ui',
    },
  },
})
