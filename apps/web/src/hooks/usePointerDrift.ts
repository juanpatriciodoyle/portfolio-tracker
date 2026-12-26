import { useEffect } from 'react';
import { useMotionValue, useSpring, useTransform, type MotionValue } from 'motion/react';
import { usePointerPosition } from 'motion-plus/react';
import { layerShift, pointerFromCentre } from '../lib/parallax';

/** Heavy and settled: a layer drifts after the pointer and never overshoots. */
const DRIFT = { visualDuration: 0.9, bounce: 0 };

/**
 * Where the pointer is from the middle of the window, smoothed. Only a mouse moves it, once a frame at most, and only
 * motion values change: following the pointer renders nothing again.
 */
export function usePointerDrift(follows: boolean) {
  const pointer = usePointerPosition();
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);

  useEffect(() => {
    if (!follows) {
      rawX.set(0);
      rawY.set(0);
      return;
    }
    const follow = () => {
      const at = pointerFromCentre({ x: pointer.x.get(), y: pointer.y.get() }, { width: window.innerWidth, height: window.innerHeight });
      rawX.set(at.x);
      rawY.set(at.y);
    };
    // Only changes are heard: before the pointer first moves it has no place to read.
    const stopX = pointer.x.on('change', follow);
    const stopY = pointer.y.on('change', follow);
    return () => {
      stopX();
      stopY();
    };
  }, [follows, pointer.x, pointer.y, rawX, rawY]);

  return [useSpring(rawX, DRIFT), useSpring(rawY, DRIFT)] as const;
}

/** How one layer moves with the drift: against the pointer, `depth` pixels at the edge of the screen. */
export function useLayer(x: MotionValue<number>, y: MotionValue<number>, depth: number) {
  return {
    x: useTransform(() => layerShift(x.get(), depth)),
    y: useTransform(() => layerShift(y.get(), depth)),
  };
}
