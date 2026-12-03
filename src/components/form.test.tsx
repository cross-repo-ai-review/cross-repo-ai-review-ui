import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TextField } from './form';

describe('TextField', () => {
  it('ties the label to the input', () => {
    render(<TextField label="Username" />);
    expect(screen.getByLabelText('Username')).toBeInTheDocument();
  });

  it('reads out the hint and the error with the field, and marks it invalid', () => {
    render(<TextField label="Password" hint="At least 12 characters" error="Too short" />);
    const input = screen.getByLabelText('Password');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('At least 12 characters Too short');
  });

  it('is not marked invalid without an error', () => {
    render(<TextField label="Password" hint="Hint" />);
    expect(screen.getByLabelText('Password')).not.toHaveAttribute('aria-invalid');
  });

  it('keeps two fields apart', () => {
    render(
      <>
        <TextField label="One" hint="first" />
        <TextField label="Two" hint="second" />
      </>,
    );
    expect(screen.getByLabelText('One')).toHaveAccessibleDescription('first');
    expect(screen.getByLabelText('Two')).toHaveAccessibleDescription('second');
  });

  it('passes the attributes a browser needs to the input', () => {
    render(<TextField label="Password" type="password" autoComplete="new-password" required />);
    const input = screen.getByLabelText('Password');
    expect(input).toHaveAttribute('type', 'password');
    expect(input).toHaveAttribute('autocomplete', 'new-password');
    expect(input).toBeRequired();
  });

  it('uses 16px text so a phone does not zoom on focus', () => {
    render(<TextField label="Name" />);
    expect(screen.getByLabelText('Name').className).toContain('text-base');
  });
});
