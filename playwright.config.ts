import { defineConfig, devices } from '@playwright/test';

const gl = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  workers: 3,
  timeout: 60_000,
  snapshotPathTemplate: '{testDir}/baseline/{arg}{ext}',
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 1280, height: 720 },
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], launchOptions: { args: gl } },
    },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: [
    {
      command:
        'npx vite build --mode test && npx vite preview --mode test --port 4173 --strictPort',
      url: 'http://localhost:4173',
      timeout: 60_000,
    },
    {
      // The production build, served from a subpath as GitHub Pages would.
      command:
        'npx vite build --outDir dist-sub/counterweight && node tests/e2e/serve.js dist-sub 4174',
      url: 'http://localhost:4174/counterweight/',
      timeout: 60_000,
    },
  ],
});
