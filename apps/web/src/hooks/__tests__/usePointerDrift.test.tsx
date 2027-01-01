import { renderHook, waitFor } from '@testing-library/react';
import { motionValue } from 'motion/react';
import { describe, expect, it, vi } from 'vitest';
import { layerShift } from '../../lib/parallax';
import { useLayer, usePointerDrift } from '../usePointerDrift';

const pointer = vi.hoisted(() => ({ value: null as null | { x: ReturnType<typeof motionValue<number>>; y: ReturnType<typeof motionValue<number>> } }));
vi.mock('motion-plus/react', () => ({ usePointerPosition: () => pointer.value }));

describe('usePointerDrift', () => {
  it('drifts after the pointer while following, and returns to the middle when told to stop', async () => {
    pointer.value = { x: motionValue(0), y: motionValue(0) };
    const { result, rerender } = renderHook(({ follows }) => usePointerDrift(follows), { initialProps: { follows: true } });
    const [x, y] = result.current;
    pointer.value.x.set(window.innerWidth);
    pointer.value.y.set(window.innerHeight);
    await waitFor(() => expect(Math.min(x.get(), y.get())).toBeGreaterThan(0.3), { timeout: 4000 });

    rerender({ follows: false });
    await waitFor(() => expect(Math.max(Math.abs(x.get()), Math.abs(y.get()))).toBeLessThan(0.05), { timeout: 4000 });
    // Deaf to the pointer now
    pointer.value.x.set(0);
    expect(Math.abs(x.get())).toBeLessThan(0.05);
  });
});

describe('useLayer', () => {
  it('shifts a layer against the pointer by its depth', () => {
    const x = motionValue(1);
    const y = motionValue(-1);
    const { result } = renderHook(() => useLayer(x, y, 20));
    expect(result.current.x.get()).toBe(layerShift(1, 20));
    expect(result.current.y.get()).toBe(layerShift(-1, 20));
  });
});
