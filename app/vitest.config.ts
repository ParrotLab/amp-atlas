import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    // Some machines rewrite GitHub urls through GIT_CONFIG_* variables, which changes what
    // `git remote get-url` reports. Ignore them so the remote tests see the urls they set.
    env: { GIT_CONFIG_COUNT: '0' },
    include: ['src/**/__tests__/**/*.test.ts', 'src/**/__tests__/**/*.test.tsx'],
    // jsdom provides browser globals (localStorage, window) for renderer tests.
    // Node built-ins (fs, child_process, simple-git) still work under jsdom, so
    // main-process tests run fine here too. (environmentMatchGlobs was removed in vitest 4.)
    environment: 'jsdom',
    // Mocks mermaid, which cannot render under jsdom (no SVG layout).
    setupFiles: ['./vitest.setup.ts'],
  },
})
