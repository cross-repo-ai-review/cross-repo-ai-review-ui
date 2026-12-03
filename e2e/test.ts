import { expect, test as base } from '@playwright/test';

/**
 * `test` with one more check on every flow: the browser must not report a Content Security Policy
 * violation. Against `pnpm e2e` (the preview server) there is no policy, so it is inert there; against
 * the container image (`E2E_BASE_URL`, see playwright.config.ts) it fails when the policy in
 * docker/nginx.conf.template blocks something the app needs.
 */
export const test = base.extend<{ cspViolations: string[] }>({
  cspViolations: [
    async ({ page }, use) => {
      const violations: string[] = [];
      page.on('console', (message) => {
        if (/Content Security Policy|violates the following/i.test(message.text()))
          violations.push(message.text());
      });
      await use(violations);
      expect(violations, 'The page broke its Content Security Policy').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
