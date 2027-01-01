import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStorage } from '../../test/memoryStorage';
import { readAuthToken, storeAuthToken } from '../authorizedFetch';

describe('the session token', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is read back once stored', () => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    storeAuthToken('tok-123');
    expect(readAuthToken()).toBe('tok-123');
  });

  it('reads as signed out, and storing does not fail, when storage is blocked', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    expect(() => storeAuthToken('tok-123')).not.toThrow();
    expect(readAuthToken()).toBeNull();
  });
});
