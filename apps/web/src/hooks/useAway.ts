import { useEffect, useRef } from 'react';
import { usePointerPosition } from 'motion-plus/react';

/** How long the mouse stays away before the invitation to play is put down. */
export const AWAY_MS = 3000;

/**
 * Calls `onAway` once the mouse has been away from both the scene's things and the ways in for a while. Leaving the window
 * counts as away. While `watching` is false nothing is timed.
 */
export function useAway(watching: boolean, near: (x: number, y: number) => boolean, quiet: () => boolean, onAway: () => void) {
  const pointer = usePointerPosition();
  const latest = useRef({ near, onAway });
  useEffect(() => {
    latest.current = { near, onAway };
  });

  useEffect(() => {
    if (!watching) return;
    let timer: number | undefined;
    const stay = () => {
      window.clearTimeout(timer);
      timer = undefined;
    };
    const leave = () => {
      if (timer !== undefined || quiet()) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        if (!quiet()) latest.current.onAway();
      }, AWAY_MS);
    };
    const look = () => {
      if (quiet() || latest.current.near(pointer.x.get(), pointer.y.get())) stay();
      else leave();
    };
    const stopX = pointer.x.on('change', look);
    const stopY = pointer.y.on('change', look);
    document.documentElement.addEventListener('mouseleave', leave);
    return () => {
      stopX();
      stopY();
      document.documentElement.removeEventListener('mouseleave', leave);
      stay();
    };
  }, [watching, quiet, pointer.x, pointer.y]);
}
