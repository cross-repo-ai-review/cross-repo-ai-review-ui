import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Pagination } from './pagination';

const props = {
  from: 21,
  to: 40,
  total: 134,
  pageSize: 20,
  hasPrevious: true,
  hasNext: true,
  busy: false,
  onPrevious: () => undefined,
  onNext: () => undefined,
  onPageSize: () => undefined,
};

describe('Pagination', () => {
  it('says where the table is and offers the page sizes', () => {
    render(<Pagination {...props} />);
    expect(screen.getByText('Showing 21–40 of 134')).toBeInTheDocument();
    expect(screen.getByLabelText('Rows per Page')).toHaveValue('20');
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['10', '20', '50']);
  });

  it('says there are no rows', () => {
    render(<Pagination {...props} total={0} from={0} to={0} hasPrevious={false} hasNext={false} />);
    expect(screen.getByText('No rows')).toBeInTheDocument();
  });

  it('moves with Previous and Next, and changes the page size', async () => {
    const user = userEvent.setup();
    const onPrevious = vi.fn();
    const onNext = vi.fn();
    const onPageSize = vi.fn();
    render(
      <Pagination {...props} onPrevious={onPrevious} onNext={onNext} onPageSize={onPageSize} />,
    );
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.selectOptions(screen.getByLabelText('Rows per Page'), '50');
    expect(onPrevious).toHaveBeenCalledOnce();
    expect(onNext).toHaveBeenCalledOnce();
    expect(onPageSize).toHaveBeenCalledWith(50);
  });

  it('disables a direction that leads nowhere, and both while a page is loading', () => {
    const { rerender } = render(<Pagination {...props} hasPrevious={false} hasNext={false} />);
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    rerender(<Pagination {...props} busy />);
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });
});
