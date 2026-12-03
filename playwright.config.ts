import { defineConfig } from '@playwright/test';

// The built app is served as it ships, and the hub is mocked in the browser (see e2e/hub.ts), so
// these flows need no hub, no database and no GitHub. Every flow runs at a phone and a desktop width.
const PORT = 4173;
// Against the container image instead (see the Dockerfile): `E2E_BASE_URL=http://localhost:18080 pnpm e2e`.
// Nothing is built or served then, and the nginx headers, the policy included, are the ones under test.
const external = process.env['E2E_BASE_URL'];

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: 0,
  reporter: [['list']],
  use: { baseURL: external ?? `http://localhost:${String(PORT)}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'phone-360', use: { viewport: { width: 360, height: 740 } } },
    { name: 'desktop-1440', use: { viewport: { width: 1440, height: 900 } } },
  ],
  ...(external === undefined && {
    webServer: {
      command: `pnpm build && pnpm exec vite preview --port ${String(PORT)} --strictPort`,
      url: `http://localhost:${String(PORT)}`,
      reuseExistingServer: !process.env['CI'],
      timeout: 120_000,
    },
  }),
});
