import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Remove once M2 lands the first rate-limiter tests.
    passWithNoTests: true,
  },
})
