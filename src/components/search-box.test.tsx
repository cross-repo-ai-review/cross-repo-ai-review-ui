import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SearchBox } from './search-box';

describe('SearchBox', () => {
  it('is a labelled search field', () => {
    render(<SearchBox label="Search people" onSearch={() => undefined} />);
    expect(screen.getByRole('searchbox', { name: 'Search People' })).toHaveAttribute(
      'maxlength',
      '100',
    );
  });

  it('tells the page once typing pauses, with the text trimmed, not on every key', async () => {
    const user = userEvent.setup();
    const onSearch = vi.fn();
    render(<SearchBox label="Search" onSearch={onSearch} debounceMs={50} />);
    await user.type(screen.getByRole('searchbox'), '  ali ');
    expect(onSearch).not.toHaveBeenCalled();
    await vi.waitFor(() => {
      expect(onSearch).toHaveBeenCalledWith('ali');
    });
    expect(onSearch).toHaveBeenCalledOnce();
  });

  it('sends an empty string when the text is cleared, and nothing for spaces alone', async () => {
    const user = userEvent.setup();
    const onSearch = vi.fn();
    render(<SearchBox label="Search" onSearch={onSearch} debounceMs={30} />);
    const box = screen.getByRole('searchbox');
    await user.type(box, '   ');
    await new Promise((r) => setTimeout(r, 80));
    expect(onSearch).not.toHaveBeenCalled();
    await user.type(box, 'bob');
    await vi.waitFor(() => {
      expect(onSearch).toHaveBeenLastCalledWith('bob');
    });
    await user.clear(box);
    await vi.waitFor(() => {
      expect(onSearch).toHaveBeenLastCalledWith('');
    });
  });
});
