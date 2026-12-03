import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PlacesDialog } from './places-dialog';
import type { Consumer } from './use-uses';

const place = (n: number, over: Partial<Consumer['usages'][number]> = {}) => ({
  path: `src/file-${String(n).padStart(2, '0')}.jsx`,
  line: n * 10,
  snippet: `<Button id={${String(n)}} />`,
  foundBy: ['react@1.0.0'],
  ...over,
});
const consumerOf = (count: number, over: Partial<Consumer> = {}): Consumer => ({
  repo: 'cart',
  packagePath: '.',
  version: 2,
  usages: Array.from({ length: count }, (_, i) => place(i + 1)),
  ...over,
});
const show = (consumer: Consumer, onClose = vi.fn()) => {
  const user = userEvent.setup();
  const { unmount } = render(<PlacesDialog consumer={consumer} onClose={onClose} />);
  return { user, onClose, unmount, dialog: within(screen.getByRole('dialog')) };
};
const header = (dialog: ReturnType<typeof within>, n: number) =>
  dialog.getByRole('button', { name: new RegExp(`file-${String(n).padStart(2, '0')}`) });

describe('the places that use a contract', () => {
  it('opens wide, names the repo, the package and how many places', () => {
    const { dialog } = show(consumerOf(3));
    expect(screen.getByRole('dialog').className).toContain('max-w-5xl');
    expect(dialog.getByRole('heading', { name: 'Places That Use It' })).toBeInTheDocument();
    expect(dialog.getByText(/cart, package/)).toHaveTextContent('3 places');
  });

  it('says one place in the singular', () => {
    const { dialog } = show(consumerOf(1));
    expect(dialog.getByText(/cart, package/)).toHaveTextContent('1 place');
    expect(dialog.getByText(/cart, package/)).not.toHaveTextContent('1 places');
  });

  describe('each place', () => {
    it('has the file path alone as its title, and who found it beside it', () => {
      const { dialog } = show(
        consumerOf(1, { usages: [place(1, { foundBy: ['react@1.0.0', 'js-modules@1.3.0'] })] }),
      );
      const title = header(dialog, 1);
      expect(within(title).getByText('src/file-01.jsx')).toBeInTheDocument();
      expect(title).toHaveTextContent('Found by react@1.0.0, js-modules@1.3.0');
      // Not the line number: that is inside.
      expect(title).not.toHaveTextContent('10');
    });

    it('starts open, showing the line number and then the line of code', () => {
      const { dialog } = show(consumerOf(1));
      expect(header(dialog, 1)).toHaveAttribute('aria-expanded', 'true');
      const body = document.getElementById(header(dialog, 1).getAttribute('aria-controls') ?? '');
      expect(body).toHaveTextContent('Line 10');
      expect(within(body as HTMLElement).getByText('<Button id={1} />')).toBeInTheDocument();
      expect(body?.textContent?.indexOf('Line 10')).toBeLessThan(
        body?.textContent?.indexOf('<Button') ?? -1,
      );
    });

    it('says when no line of code was kept', () => {
      const { dialog } = show(consumerOf(1, { usages: [place(1, { snippet: undefined })] }));
      expect(dialog.getByText('No line of code was kept for this place.')).toBeInTheDocument();
      expect(dialog.queryByText(/<Button/)).not.toBeInTheDocument();
    });

    it('closes and opens again with a click on its title', async () => {
      const { dialog, user } = show(consumerOf(2));
      await user.click(header(dialog, 1));
      expect(header(dialog, 1)).toHaveAttribute('aria-expanded', 'false');
      expect(dialog.queryByText('<Button id={1} />')).not.toBeInTheDocument();
      expect(dialog.getByText('<Button id={2} />')).toBeInTheDocument();
      await user.click(header(dialog, 1));
      expect(dialog.getByText('<Button id={1} />')).toBeInTheDocument();
    });

    it('keeps the long path together and puts who found it on the right, below when the path takes the line', () => {
      const long = `${'packages/very-long-folder-name/'.repeat(8)}Component.jsx`;
      const { dialog } = show(consumerOf(1, { usages: [place(1, { path: long })] }));
      const title = dialog.getByRole('button', { name: new RegExp('Component\\.jsx') });
      const path = within(title).getByText(long);
      expect(path.className).toContain('break-all');
      expect(path.className).toContain('max-w-full');
      const foundBy = within(title).getByText('Found by react@1.0.0');
      // A wrapping row, with who found it pushed to the right edge whether it is beside or below.
      expect(foundBy.parentElement?.className).toContain('flex-wrap');
      expect(foundBy.className).toContain('ml-auto');
    });
  });

  describe('Expand all and Collapse all', () => {
    it('close every place and open them again, and are off when they would change nothing', async () => {
      const { dialog, user } = show(consumerOf(3));
      const expand = dialog.getByRole('button', { name: 'Expand all' });
      const collapse = dialog.getByRole('button', { name: 'Collapse all' });
      expect(expand).toBeDisabled();
      expect(collapse).toBeEnabled();
      await user.click(collapse);
      for (const n of [1, 2, 3])
        expect(header(dialog, n)).toHaveAttribute('aria-expanded', 'false');
      expect(collapse).toBeDisabled();
      expect(expand).toBeEnabled();
      await user.click(expand);
      for (const n of [1, 2, 3]) expect(header(dialog, n)).toHaveAttribute('aria-expanded', 'true');
    });

    it('are kept to the right of the list, beside the summary or below it', () => {
      const { dialog } = show(consumerOf(3));
      const group = dialog.getByRole('button', { name: 'Expand all' }).parentElement;
      expect(group?.className).toContain('ml-auto');
      expect(group?.className).toContain('justify-end');
      expect(group?.parentElement?.className).not.toContain('justify-between');
    });

    it('turn on after one place is closed', async () => {
      const { dialog, user } = show(consumerOf(3));
      await user.click(header(dialog, 2));
      expect(dialog.getByRole('button', { name: 'Expand all' })).toBeEnabled();
      await user.click(dialog.getByRole('button', { name: 'Expand all' }));
      expect(header(dialog, 2)).toHaveAttribute('aria-expanded', 'true');
    });
  });

  describe('paging', () => {
    it('is not there for 10 places or fewer', () => {
      for (const count of [1, 9, 10]) {
        const { dialog, unmount } = show(consumerOf(count));
        expect(dialog.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
        expect(dialog.getAllByRole('listitem')).toHaveLength(count);
        unmount();
      }
    });

    it('shows ten at a time for 11 or more, with where it is and the way on', async () => {
      const { dialog, user } = show(consumerOf(23));
      const nav = within(dialog.getByRole('navigation', { name: 'Pagination' }));
      expect(nav.getByText('Showing 1–10 of 23')).toBeInTheDocument();
      expect(dialog.getAllByRole('listitem')).toHaveLength(10);
      expect(dialog.queryByRole('button', { name: /file-11/ })).not.toBeInTheDocument();
      expect(nav.getByRole('button', { name: 'Previous' })).toBeDisabled();
      await user.click(nav.getByRole('button', { name: 'Next' }));
      expect(nav.getByText('Showing 11–20 of 23')).toBeInTheDocument();
      expect(header(dialog, 11)).toBeInTheDocument();
      await user.click(nav.getByRole('button', { name: 'Next' }));
      expect(nav.getByText('Showing 21–23 of 23')).toBeInTheDocument();
      expect(dialog.getAllByRole('listitem')).toHaveLength(3);
      expect(nav.getByRole('button', { name: 'Next' })).toBeDisabled();
      await user.click(nav.getByRole('button', { name: 'Previous' }));
      expect(nav.getByText('Showing 11–20 of 23')).toBeInTheDocument();
    });

    it('changes the page size and goes back to the first page', async () => {
      const { dialog, user } = show(consumerOf(23));
      const nav = within(dialog.getByRole('navigation', { name: 'Pagination' }));
      await user.click(nav.getByRole('button', { name: 'Next' }));
      await user.selectOptions(nav.getByLabelText(/rows per page/i), '20');
      expect(nav.getByText('Showing 1–20 of 23')).toBeInTheDocument();
      expect(dialog.getAllByRole('listitem')).toHaveLength(20);
    });

    it('keeps the places that were closed when the page changes, and Collapse all closes every page', async () => {
      const { dialog, user } = show(consumerOf(12));
      const nav = within(dialog.getByRole('navigation', { name: 'Pagination' }));
      await user.click(header(dialog, 1));
      await user.click(nav.getByRole('button', { name: 'Next' }));
      expect(header(dialog, 11)).toHaveAttribute('aria-expanded', 'true');
      await user.click(dialog.getByRole('button', { name: 'Collapse all' }));
      expect(header(dialog, 11)).toHaveAttribute('aria-expanded', 'false');
      await user.click(nav.getByRole('button', { name: 'Previous' }));
      expect(header(dialog, 1)).toHaveAttribute('aria-expanded', 'false');
      expect(header(dialog, 10)).toHaveAttribute('aria-expanded', 'false');
      expect(dialog.getByRole('button', { name: 'Collapse all' })).toBeDisabled();
    });
  });

  it('closes at the bottom right', async () => {
    const { dialog, user, onClose } = show(consumerOf(2));
    await user.click(dialog.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
