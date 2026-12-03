import { screen, within } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';

/** Opens a screen the way a person does: the Settings entry of the menu, then its pill. */
export async function openFromSettings(user: ReturnType<typeof userEvent.setup>, pill: string) {
  const main = await screen.findByRole('navigation', { name: 'Main' });
  await user.click(within(main).getByRole('link', { name: 'Settings' }));
  const pills = await screen.findByRole('navigation', { name: 'Settings' });
  await user.click(within(pills).getByRole('link', { name: pill }));
}
