import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { renderApp } from '../test/render-app';

afterEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

describe('theme', () => {
  it("starts from the device's setting, and has no separate toggle in the header", async () => {
    renderApp();
    await screen.findByRole('button', { name: 'Ada Admin' });
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(screen.queryByRole('button', { name: /^Theme:/ })).not.toBeInTheDocument();
  });

  it('offers only Light and Dark', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(await screen.findByRole('button', { name: 'Ada Admin' }));
    const choices = within(screen.getByRole('menu')).getAllByRole('menuitemradio');
    expect(choices.map((c) => c.textContent)).toEqual(['Light', 'Dark']);
  });

  it('is chosen from the user menu and applied to the page', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(await screen.findByRole('button', { name: 'Ada Admin' }));
    await user.click(
      within(screen.getByRole('menu')).getByRole('menuitemradio', { name: 'Light' }),
    );
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(window.localStorage.length).toBe(1);
  });
});
