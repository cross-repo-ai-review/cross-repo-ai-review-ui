import { describe, expect, it } from 'vitest';
import { newPasswordProblem } from './password-rules';

const ctx = { username: 'Ada@Example.com', current: 'the current one 1' };

describe('newPasswordProblem', () => {
  it('accepts 12 to 128 characters', () => {
    expect(newPasswordProblem('a'.repeat(12), ctx)).toBeUndefined();
    expect(newPasswordProblem('a'.repeat(128), ctx)).toBeUndefined();
  });

  it('refuses fewer and more, counting characters rather than bytes', () => {
    expect(newPasswordProblem('a'.repeat(11), ctx)).toMatch(/at least 12/);
    expect(newPasswordProblem('a'.repeat(129), ctx)).toMatch(/at most 128/);
    expect(newPasswordProblem('\u{1F600}'.repeat(12), ctx)).toBeUndefined();
    expect(newPasswordProblem('\u{1F600}'.repeat(11), ctx)).toMatch(/at least 12/);
  });

  it('refuses the username in any case', () => {
    expect(newPasswordProblem('ada@example.com', { ...ctx, username: 'ADA@example.com' })).toMatch(
      /username/,
    );
  });

  it('refuses the current password', () => {
    expect(newPasswordProblem('the current one 1', ctx)).toMatch(/different/);
  });

  it('has no composition rules', () => {
    expect(newPasswordProblem('alllowercaseletters', ctx)).toBeUndefined();
  });
});
