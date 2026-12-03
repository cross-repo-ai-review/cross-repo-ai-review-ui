import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EmptyState, ErrorState, LoadingState } from './states';

describe('LoadingState', () => {
  it('announces itself as a status', () => {
    render(<LoadingState label="Loading repos…" />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading repos…');
  });
});

describe('EmptyState', () => {
  it('shows the title, the explanation and the action', () => {
    render(
      <EmptyState title="No repos yet" action={<a href="/setup">Add a repo</a>}>
        Add one to start the brain.
      </EmptyState>,
    );
    expect(screen.getByRole('heading', { name: 'No repos yet' })).toBeInTheDocument();
    expect(screen.getByText('Add one to start the brain.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add a repo' })).toBeInTheDocument();
  });
});

describe('ErrorState', () => {
  it('is an alert with the message and the request id', () => {
    render(<ErrorState message="The hub said no" requestId="req-9" />);
    expect(screen.getByRole('alert')).toHaveTextContent('The hub said no');
    expect(screen.getByText('Request id: req-9')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('calls onRetry from the button', async () => {
    const onRetry = vi.fn();
    render(<ErrorState message="Failed" onRetry={onRetry} />);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
