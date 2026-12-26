import { useLayoutEffect, useState, type RefObject } from 'react';

/** True while a scrolling box holds more below what it shows. It looks again as it is scrolled or resized, and when `content` changes. */
export function useMoreBelow(box: RefObject<HTMLElement | null>, content: unknown): boolean {
  const [more, setMore] = useState(false);

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    // A pixel of play: a zoomed page measures in fractions.
    const look = () => setMore(element.scrollHeight - element.clientHeight - element.scrollTop > 1);
    look();
    element.addEventListener('scroll', look, { passive: true });
    const resized = typeof ResizeObserver === 'function' ? new ResizeObserver(look) : null;
    resized?.observe(element);
    for (const child of element.children) resized?.observe(child);
    return () => {
      element.removeEventListener('scroll', look);
      resized?.disconnect();
    };
  }, [box, content]);

  return more;
}
