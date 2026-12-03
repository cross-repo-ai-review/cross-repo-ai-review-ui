import { describe, expect, it } from 'vitest';
import { hasRole } from './roles';

describe('hasRole', () => {
  it.each([
    ['viewer', 'viewer', true],
    ['viewer', 'auditor', false],
    ['viewer', 'admin', false],
    ['auditor', 'viewer', true],
    ['auditor', 'auditor', true],
    ['auditor', 'admin', false],
    ['admin', 'viewer', true],
    ['admin', 'auditor', true],
    ['admin', 'admin', true],
  ] as const)('%s needing %s is %s', (role, atLeast, expected) => {
    expect(hasRole(role, atLeast)).toBe(expected);
  });
});
