import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAllDrafts } from '../../lib/stepDraft';
import { createMemoryStorage } from '../../test/memoryStorage';
import { useFirstRun } from '../useFirstRun';

const session = () => renderHook(({ empty }) => useFirstRun(empty), { initialProps: { empty: true } });

beforeEach(() => {
  vi.stubGlobal('sessionStorage', createMemoryStorage());
});

describe('useFirstRun', () => {
  it('has not begun for an account that already has something', () => {
    const { result } = renderHook(() => useFirstRun(false));
    expect(result.current.started).toBe(false);
    expect(sessionStorage.length).toBe(0);
  });

  it('begins with an empty account and stays for the session once something is saved', () => {
    const { result, rerender } = session();
    expect(result.current.started).toBe(true);
    rerender({ empty: false });
    expect(result.current.started).toBe(true);
  });

  it('remembers across a refresh what was put off', () => {
    const first = session();
    act(() => first.result.current.skip('have'));
    first.unmount();

    const after = renderHook(() => useFirstRun(false));
    expect(after.result.current.started).toBe(true);
    expect(after.result.current.skipped).toEqual(['have']);
  });

  it('remembers a step brought back and put off again, also after a refresh', () => {
    const first = session();
    act(() => first.result.current.skip('month'));
    first.unmount();

    const second = session();
    act(() => second.result.current.restore('month'));
    act(() => second.result.current.skip('month'));
    second.unmount();

    expect(session().result.current.skipped).toEqual(['month']);
  });

  it('forgets everything when the session ends', () => {
    const first = session();
    act(() => first.result.current.skip('have'));
    first.unmount();

    clearAllDrafts(sessionStorage);
    expect(renderHook(() => useFirstRun(false)).result.current).toMatchObject({ started: false, skipped: [] });
  });

  it('starts fresh from a damaged or unknown note rather than trusting it', () => {
    sessionStorage.setItem('draft:first-steps', JSON.stringify({ step: 0, values: { started: true, skipped: ['payroll'] } }));
    expect(renderHook(() => useFirstRun(false)).result.current).toMatchObject({ started: false, skipped: [] });
  });
});
