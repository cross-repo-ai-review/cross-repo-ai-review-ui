import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderApp, signedIn } from '../test/render-app';

// jsdom has no layout, so both the sidebar and the drawer button exist in the DOM; the Tailwind
// classes (`hidden md:block`, `md:hidden`) decide which one a person sees. These tests cover the
// behaviour of the drawer, not the breakpoint.
describe('app shell', () => {
  it('has a main landmark, a labelled navigation and the current page marked', async () => {
    renderApp();
    await signedIn();
    expect(screen.getByRole('main')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('opens the drawer, moves focus into it and makes the page behind inert', async () => {
    const user = userEvent.setup();
    renderApp();
    await signedIn();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open navigation' }));
    const dialog = screen.getByRole('dialog', { name: 'Navigation' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('button', { name: 'Close navigation' })).toHaveFocus();
    expect(screen.getByRole('main').closest('[inert]')).not.toBeNull();
  });

  it('closes with the button and returns focus to the menu button', async () => {
    const user = userEvent.setup();
    renderApp();
    await signedIn();
    const menu = screen.getByRole('button', { name: 'Open navigation' });
    await user.click(menu);
    await user.click(screen.getByRole('button', { name: 'Close navigation' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(menu).toHaveFocus();
    expect(screen.getByRole('main').closest('[inert]')).toBeNull();
  });

  it('closes with Escape', async () => {
    const user = userEvent.setup();
    renderApp();
    await signedIn();
    await user.click(screen.getByRole('button', { name: 'Open navigation' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes when the backdrop is clicked', async () => {
    const user = userEvent.setup();
    renderApp();
    await signedIn();
    await user.click(screen.getByRole('button', { name: 'Open navigation' }));
    await user.click(screen.getByTestId('drawer-backdrop'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes after a link in the drawer is chosen', async () => {
    const user = userEvent.setup();
    renderApp();
    await signedIn();
    await user.click(screen.getByRole('button', { name: 'Open navigation' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('link', { name: 'Overview' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('gives the page the full width, with padding that grows with the screen', async () => {
    renderApp();
    await signedIn();
    const main = screen.getByRole('main');
    expect(main).toHaveClass('w-full', 'px-4', 'sm:px-8', 'lg:px-12');
    expect(main.className).not.toMatch(/max-w-|mx-auto/);
  });

  describe('the header', () => {
    it('spans the page above the sidebar, with the logo and the name side by side', async () => {
      const { container } = renderApp();
      await signedIn();
      const header = screen.getByRole('banner');
      const logo = header.querySelector('img') as HTMLImageElement;
      const name = within(header).getByText('Cross-Repo AI Review');
      expect(logo).toHaveAttribute('src', '/favicon.svg');
      expect(logo.parentElement).toBe(name.parentElement);
      expect(logo.parentElement).toHaveClass('flex', 'items-center');
      // Above the sidebar and the page, not inside either of them.
      const aside = container.querySelector('aside') as HTMLElement;
      expect(header.compareDocumentPosition(aside) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(aside).not.toContainElement(header);
      expect(screen.getByRole('main')).not.toContainElement(header);
      expect(within(aside).queryByText('Cross-Repo AI Review')).not.toBeInTheDocument();
    });
  });

  describe('the sidebar', () => {
    afterEach(() => {
      window.localStorage.clear();
      vi.restoreAllMocks();
    });

    const aside = (container: HTMLElement) => container.querySelector('aside') as HTMLElement;

    it('puts the hamburger first and the links below it, each with an icon and its name', async () => {
      const { container } = renderApp();
      await signedIn();
      const side = within(aside(container));
      const toggle = side.getByRole('button', { name: 'Collapse navigation' });
      const nav = side.getByRole('navigation', { name: 'Main' });
      expect(toggle.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(toggle.querySelector('svg')).not.toBeNull();
      const links = within(nav).getAllByRole('link');
      expect(links.map((l) => l.textContent)).toEqual([
        'Overview',
        'Repos',
        'Scans',
        'Reviews',
        'Analytics',
        'Who Uses This',
        'AI Providers',
        'Audit Log',
        'Settings',
      ]);
      for (const link of links) expect(link.querySelector('svg')).not.toBeNull();
    });

    it('collapses to the icons, still names every link, and expands again', async () => {
      const user = userEvent.setup();
      const { container } = renderApp();
      await signedIn();
      const side = within(aside(container));
      expect(side.getByRole('button', { name: 'Collapse navigation' })).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      expect(aside(container)).toHaveClass('w-64');

      await user.click(side.getByRole('button', { name: 'Collapse navigation' }));
      const toggle = side.getByRole('button', { name: 'Expand navigation' });
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(aside(container)).toHaveClass('w-16');
      const settings = side.getByRole('link', { name: 'Settings' });
      expect(settings).toHaveAttribute('title', 'Settings');
      expect(within(settings).getByText('Settings')).toHaveClass('sr-only');
      expect(settings.querySelector('svg')).not.toBeNull();

      await user.click(toggle);
      expect(aside(container)).toHaveClass('w-64');
      expect(side.getByRole('link', { name: 'Settings' })).not.toHaveAttribute('title');
      expect(
        within(side.getByRole('link', { name: 'Settings' })).getByText('Settings'),
      ).not.toHaveClass('sr-only');
    });

    it('remembers the choice for the next visit', async () => {
      const user = userEvent.setup();
      const first = renderApp();
      await signedIn();
      await user.click(screen.getByRole('button', { name: 'Collapse navigation' }));
      first.unmount();

      const second = renderApp();
      await signedIn();
      expect(aside(second.container)).toHaveClass('w-16');
    });

    it('still works when the browser will not keep the choice', async () => {
      const user = userEvent.setup();
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('blocked');
      });
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('blocked');
      });
      const { container } = renderApp();
      await signedIn();
      expect(aside(container)).toHaveClass('w-64');
      await user.click(screen.getByRole('button', { name: 'Collapse navigation' }));
      expect(aside(container)).toHaveClass('w-16');
    });

    it('shows a viewer only the links a viewer may open, collapsed or not', async () => {
      const user = userEvent.setup();
      const { meAs } = await import('../mocks/handlers');
      const { server } = await import('../mocks/server');
      server.use(meAs('viewer'));
      const { container } = renderApp();
      await signedIn();
      await user.click(screen.getByRole('button', { name: 'Collapse navigation' }));
      const links = within(aside(container)).getAllByRole('link');
      expect(links.map((l) => l.getAttribute('title'))).toEqual([
        'Overview',
        'Repos',
        'Scans',
        'Reviews',
        'Analytics',
        'Who Uses This',
        'AI Providers',
        'Settings',
      ]);
    });
  });
});
