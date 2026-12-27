import { defineConfig } from 'vitest/config';

// `vite build --mode test` keeps the browser-test hook; every other build drops it.
export default defineConfig(({ mode }) => ({
  base: './',
  define: { __TEST_HOOK__: JSON.stringify(mode === 'test') },
  // Most of the main chunk is Rapier, which carries its WebAssembly inside.
  build: { outDir: mode === 'test' ? 'dist-test' : 'dist', chunkSizeWarningLimit: 4000 },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    // Some tests play out whole sieges.
    testTimeout: 20_000,
    coverage: {
      include: ['src/sim/**', 'src/game/**', 'src/narrator/**', 'src/levels/**'],
      thresholds: {
        lines: 90,
        'src/sim/**': { lines: 90 },
        'src/game/**': { lines: 90 },
        'src/narrator/**': { lines: 90 },
      },
    },
  },
}));
