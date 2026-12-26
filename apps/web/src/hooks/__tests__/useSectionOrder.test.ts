import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MutationResult } from '../../lib/apiErrors';
import { defaultOrder } from '../../lib/sectionOrder';
import { createMemoryStorage } from '../../test/memoryStorage';
import { useSectionOrder } from '../useSectionOrder';

const usual = defaultOrder(false);
const saved: MutationResult = { ok: true, value: undefined };
const refused: MutationResult = { ok: false, failure: { kind: 'network', message: 'offline' } };

type Props = Partial<Parameters<typeof useSectionOrder>[0]>;
const open = (props: Props = {}) =>
  renderHook((changed: Props) => useSectionOrder({ userId: 'u1', onScreen: true, saved: null, usual, save: async () => saved, ...changed }), { initialProps: props });

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('useSectionOrder', () => {
  it('shows the usual order until the person moves something, and theirs once they have', () => {
    expect(open().result.current.order).toEqual(usual);
    expect(open({ saved: ['HISTORY', 'CHART', 'MONTH', 'HOLDINGS', 'CASH'] }).result.current.order[0]).toBe('HISTORY');
  });

  it('shows a drag as it goes and saves once, when it is let go', async () => {
    const save = vi.fn().mockResolvedValue(saved);
    const { result } = open({ save });

    act(() => result.current.reorder(['HOLDINGS', 'CHART', 'CASH', 'HISTORY']));
    // The month is not on screen: it keeps its place.
    expect(result.current.order).toEqual(['HOLDINGS', 'MONTH', 'CHART', 'CASH', 'HISTORY']);
    expect(save).not.toHaveBeenCalled();

    await act(async () => result.current.drop());
    expect(save).toHaveBeenCalledExactlyOnceWith(['HOLDINGS', 'MONTH', 'CHART', 'CASH', 'HISTORY']);
  });

  it('saves nothing for a drag that ends where it began', async () => {
    const save = vi.fn().mockResolvedValue(saved);
    const { result } = open({ save });

    act(() => result.current.reorder(['MONTH', 'CHART', 'HOLDINGS', 'CASH', 'HISTORY']));
    act(() => result.current.reorder(['CHART', 'MONTH', 'HOLDINGS', 'CASH', 'HISTORY']));
    await act(async () => result.current.drop());

    expect(save).not.toHaveBeenCalled();
    expect(result.current.order).toEqual(usual);
  });

  it('takes back a move that could not be saved, and says so for a while', async () => {
    vi.useFakeTimers();
    const { result } = open({ save: async () => refused });

    await act(async () => result.current.apply(['MONTH', 'CHART', 'HOLDINGS', 'CASH', 'HISTORY']));

    expect(result.current.order).toEqual(usual);
    expect(result.current.failed).toBe(true);
    act(() => vi.advanceTimersByTime(7000));
    expect(result.current.failed).toBe(false);
  });

  it('opens as it last did on this device while the profile is being read, for the same person only', () => {
    localStorage.setItem('home.order', JSON.stringify({ user: 'u1', order: ['CASH', 'CHART'] }));

    expect(open({ saved: undefined }).result.current.order[0]).toBe('CASH');
    expect(open({ saved: undefined, userId: 'u2' }).result.current.order).toEqual(usual);
  });

  it('keeps on the device what was read from the profile, and forgets it when nothing was ever moved', () => {
    const { rerender } = open({ saved: ['CASH', 'CHART'] });
    expect(JSON.parse(localStorage.getItem('home.order') as string)).toEqual({ user: 'u1', order: ['CASH', 'CHART'] });

    rerender({ saved: null });
    expect(localStorage.getItem('home.order')).toBeNull();
  });
});
