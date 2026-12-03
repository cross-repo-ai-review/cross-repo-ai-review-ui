import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { groups } from './vitest.groups';

// The hub's API and sign-in routes are proxied in development so the session cookie stays on one origin.
const hub = process.env.HUB_URL ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: { '/api': hub, '/auth': hub },
  },
  test: {
    // Projects run side by side, and the files inside each also run in parallel workers.
    projects: Object.entries(groups).map(([name, folders]) => ({
      extends: true,
      test: {
        name,
        environment: 'jsdom',
        setupFiles: ['src/test/setup.ts'],
        css: false,
        include: folders.map((folder) => `${folder}/**/*.test.{ts,tsx}`),
      },
    })),
  },
});
