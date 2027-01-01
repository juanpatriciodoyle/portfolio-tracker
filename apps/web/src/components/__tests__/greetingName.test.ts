import { describe, expect, it } from 'vitest';
import { getGreetingName } from '../../lib/greeting';

describe('getGreetingName', () => {
  it.each([
    [null, 'Joe'],
    [{ name: 'Ana Pérez', email: 'ana@example.com' }, 'Ana'],
    [{ name: 'Maria', email: 'demo@portfolio.local' }, 'Joe'],
    [{ name: 'Demo account', email: 'x@example.com' }, 'Joe'],
    [{ name: 'Privacy User', email: 'lucia@example.com' }, 'Lucia'],
    [{ name: 'User', email: 'user@example.com' }, 'User'],
    [{ name: '', email: 'bruno@example.com' }, 'Bruno'],
    [{ name: null, email: null }, 'Joe'],
  ])('%o is greeted as %s', (user, expected) => {
    expect(getGreetingName(user)).toBe(expected);
  });
});
