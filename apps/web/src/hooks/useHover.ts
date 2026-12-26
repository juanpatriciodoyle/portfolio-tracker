import { useEffect, useRef } from 'react';
import { usePointerPosition } from 'motion-plus/react';
import type { Thing } from '../lib/sea/camera';

/** How long the pointer rests on something before the game takes it as a yes. */
export const DWELL_MS = 250;

/**
 * Waits for the mouse to rest on one of the scene's things, while `looking`. The scene takes no events of its own, so the
 * pointer's place is compared with outlines. Resting on one for a moment calls `onDwell`.
 */
export function useHover(looking: boolean, quiet: () => boolean, find: (x: number, y: number) => Thing | null, onDwell: () => void): void {
  const pointer = usePointerPosition();
  const latest = useRef({ find, onDwell });
  useEffect(() => {
    latest.current = { find, onDwell };
  });

  useEffect(() => {
    if (!looking) return;
    let held: Thing | null = null;
    let dwell: number | undefined;
    const look = () => {
      const thing = quiet() ? null : latest.current.find(pointer.x.get(), pointer.y.get());
      if (thing === held) return;
      held = thing;
      window.clearTimeout(dwell);
      if (thing)
        dwell = window.setTimeout(() => {
          if (!quiet()) latest.current.onDwell();
        }, DWELL_MS);
    };
    const stopX = pointer.x.on('change', look);
    const stopY = pointer.y.on('change', look);
    return () => {
      stopX();
      stopY();
      window.clearTimeout(dwell);
    };
  }, [looking, quiet, pointer.x, pointer.y]);
}
