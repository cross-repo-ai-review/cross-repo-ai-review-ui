// Test groups. Each is a vitest project, so `pnpm test --project <name>` runs one, and CI runs the
// groups side by side as separate jobs. A group is a folder (or folders) of tests that share a
// kind of work: `src/test/groups.test.ts` fails when a test file sits outside every group.
export const groups = {
  // Pure helpers, the API middleware and the small shared components: the fastest group.
  ui: ['src/lib', 'src/components', 'src/api'],
  // The app shell, theme and routing.
  app: ['src/app'],
  // One folder per screen under src/features.
  features: ['src/features'],
  // Checks on the repo's own test set-up.
  tooling: ['src/test'],
} as const;
