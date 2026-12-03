import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ConfirmDialog } from './dialog';
import { Button } from './form';
import { ActionsMenu } from './actions-menu';
import { ErrorState, LoadingState } from './states';

describe('actions that wait show a loader and cannot be pressed again', () => {
  it('a busy Button is disabled, marked busy and shows a loader, an idle one does not', () => {
    const { rerender } = render(<Button type="button">Save</Button>);
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    expect(screen.queryByTestId('spinner')).not.toBeInTheDocument();
    rerender(
      <Button type="button" busy>
        Save
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button.querySelector('[data-testid="spinner"]')).not.toBeNull();
  });

  it('the loader stands still for people who asked for less motion, and is hidden from readers', () => {
    render(
      <Button type="button" busy>
        Save
      </Button>,
    );
    const spinner = screen.getByTestId('spinner');
    expect(spinner.getAttribute('class')).toContain('motion-safe:animate-spin');
    expect(spinner).toHaveAttribute('aria-hidden', 'true');
  });

  it('Try again waits with a loader while the retry runs', () => {
    const { rerender } = render(<ErrorState message="Down" onRetry={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
    rerender(<ErrorState message="Down" onRetry={() => undefined} busy />);
    const retry = screen.getByRole('button', { name: 'Try again' });
    expect(retry).toBeDisabled();
    expect(retry.querySelector('[data-testid="spinner"]')).not.toBeNull();
  });

  it('a row Actions button waits with a loader while one of its actions runs', () => {
    const items = [
      { id: 'a', label: 'Do it', onSelect: () => undefined },
      { id: 'b', label: 'Do that', onSelect: () => undefined },
    ];
    const { rerender } = render(<ActionsMenu label="Actions for x" items={items} />);
    expect(screen.getByRole('button', { name: /Actions/ })).toBeEnabled();
    rerender(<ActionsMenu label="Actions for x" items={items} busy />);
    const trigger = screen.getByRole('button', { name: /Actions/ });
    expect(trigger).toBeDisabled();
    expect(trigger.querySelector('[data-testid="spinner"]')).not.toBeNull();
  });

  it('a row with a single action shows it as a button, which waits with a loader like the menu does', () => {
    const items = [{ id: 'a', label: 'Do it', onSelect: () => undefined }];
    const { rerender } = render(<ActionsMenu label="Actions for x" items={items} />);
    expect(screen.queryByRole('button', { name: /^Actions/ })).not.toBeInTheDocument();
    const idle = screen.getByRole('button', { name: 'Do it, x' });
    expect(idle).toBeEnabled();
    expect(idle).toHaveTextContent('Do it');
    rerender(<ActionsMenu label="Actions for x" items={items} busy />);
    const busy = screen.getByRole('button', { name: 'Do it, x' });
    expect(busy).toBeDisabled();
    expect(busy.querySelector('[data-testid="spinner"]')).not.toBeNull();
  });

  it('the confirm button of a dialog waits with a loader, Cancel stays available', () => {
    render(
      <ConfirmDialog
        title="Delete"
        confirmLabel="Delete"
        busy
        onConfirm={() => undefined}
        onCancel={() => undefined}
      >
        Sure?
      </ConfirmDialog>,
    );
    const confirm = screen.getByRole('button', { name: 'Delete' });
    expect(confirm).toBeDisabled();
    expect(confirm.querySelector('[data-testid="spinner"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();
  });

  it('a loading panel shows a loader next to its words', () => {
    render(<LoadingState label="Loading the things…" />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading the things…');
    expect(screen.getByTestId('spinner')).toBeInTheDocument();
  });
});
