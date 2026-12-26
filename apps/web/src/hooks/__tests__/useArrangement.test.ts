import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ArrangementFacts } from '../../lib/arrangement';
import { createMemoryStorage } from '../../test/memoryStorage';
import { useArrangement } from '../useArrangement';

const facts: ArrangementFacts = { employment: 'EMPLOYEE', birthYear: null, thisYear: 2026, home: null, capitalMinor: 2_000_000, coversLiving: false };
const short: ArrangementFacts = { ...facts, home: { monthlyIncomeMinor: 100000, savingsCapacityMinor: -1, totalIncomeMinor: 100000 } };

type Props = Partial<Parameters<typeof useArrangement>[0]>;
const open = (props: Props = {}) => renderHook((changed: Props) => useArrangement({ userId: 'u1', onScreen: true, facts, ...changed }), { initialProps: props });

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useArrangement', () => {
  it('settles once, keeps it while the screen is looked at, and decides again on the next visit', () => {
    const { result, rerender } = open();
    expect(result.current).toBe('PAYS');

    rerender({ facts: short });
    expect(result.current).toBe('PAYS');

    rerender({ onScreen: false, facts: short });
    rerender({ onScreen: true, facts: short });
    expect(result.current).toBe('MONTH');
  });

  it('decides nothing behind a first-run question', () => {
    const { result, rerender } = open({ covered: true });
    expect(result.current).toBeNull();

    rerender({ covered: false });
    expect(result.current).toBe('PAYS');
  });

  it('waits for answers that arrived during this visit, not the ones left from the last', () => {
    const { result, rerender } = open({ answers: [1, 1] });
    expect(result.current).toBeNull();

    rerender({ answers: [2, 1] });
    expect(result.current).toBeNull();
    rerender({ answers: [2, 2] });
    expect(result.current).toBe('PAYS');
  });

  it('opens with what was first for this person last time, and remembers what it settles on', () => {
    localStorage.setItem('home.first', JSON.stringify({ user: 'u1', first: 'OWN' }));
    const { result, rerender } = open({ facts: null });
    expect(result.current).toBe('OWN');

    rerender({ facts });
    expect(result.current).toBe('PAYS');
    expect(JSON.parse(localStorage.getItem('home.first') as string)).toEqual({ user: 'u1', first: 'PAYS' });
  });

  it('reads nothing from something unreadable', () => {
    localStorage.setItem('home.first', '{"user":');

    expect(open({ facts: null }).result.current).toBeNull();
  });
});
