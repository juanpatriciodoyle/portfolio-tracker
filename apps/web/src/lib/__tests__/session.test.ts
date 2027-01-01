import { describe, it, expect, vi, afterEach } from 'vitest';
import { createMemoryStorage } from '../../test/memoryStorage';
import { clearSession } from '../session';

describe('clearSession', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('forgets the token, the person and half-filled forms, and nothing else', () => {
    vi.stubGlobal('localStorage', createMemoryStorage({ auth_token: 't', auth_user: '{}', remembered_user: '{}' }));
    vi.stubGlobal('sessionStorage', createMemoryStorage({ 'draft:expense': '{}', profile_tab: 'x' }));

    clearSession();

    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(localStorage.getItem('auth_user')).toBeNull();
    expect(localStorage.getItem('remembered_user')).toBe('{}');
    expect(sessionStorage.getItem('draft:expense')).toBeNull();
    expect(sessionStorage.getItem('profile_tab')).toBe('x');
  });

  it('does not fail when storage is blocked', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(() => clearSession()).not.toThrow();
  });
});
