import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Copyright } from './copyright';

const TEXT = '© 2026 Prostil Hardi. Released under the MIT License.';

describe('Copyright', () => {
  it('carries the copyright and licence text exactly', () => {
    render(<Copyright />);
    expect(screen.getByText(TEXT)).toBeInTheDocument();
  });

  it('stays readable: the muted token that meets contrast, never a raw colour', () => {
    render(<Copyright />);
    expect(screen.getByText(TEXT).className).toContain('text-fg-muted');
  });

  it('collapsed, shows only the symbol but still reads out the whole text', () => {
    render(<Copyright collapsed />);
    expect(screen.getByText(TEXT)).toHaveClass('sr-only');
  });
});
