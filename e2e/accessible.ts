import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/**
 * What every screen must hold at every width: no accessibility violation that axe finds against
 * WCAG 2.1 A and AA, and no horizontal scroll of the page (CLAUDE.md, Responsive design).
 */
export async function expectAccessible(page: Page, where: string) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const found = result.violations.map(
    (v) =>
      `${v.id} (${v.impact ?? 'unknown'}): ${v.help}\n    ${v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(' '))
        .join('\n    ')}`,
  );
  expect(found, `Accessibility violations on ${where}`).toEqual([]);

  const overflow = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    view: document.documentElement.clientWidth,
  }));
  expect(overflow.scroll, `The page scrolls sideways on ${where}`).toBeLessThanOrEqual(
    overflow.view,
  );
}
