import { useLayoutEffect, useRef } from 'react';

/**
 * Says how far down the sign-in screen's words and card reach, so that the scene behind can stay below them. It reads
 * offsets, which no entrance or lift moves, and only when something changes.
 */
export function useLoginRoom(onBottom: (bottom: number) => void) {
  const listener = useRef(onBottom);
  useLayoutEffect(() => {
    listener.current = onBottom;
  });

  useLayoutEffect(() => {
    const content = document.querySelector<HTMLElement>('.login__content');
    if (!content) return;
    const measure = () => {
      const lowest = Math.max(0, ...[...content.children].map((child) => (child as HTMLElement).offsetTop + (child as HTMLElement).offsetHeight));
      listener.current(content.offsetTop + lowest);
    };
    measure();
    window.addEventListener('resize', measure);
    // A message in the card changes its height.
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(content);
    return () => {
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, []);
}
