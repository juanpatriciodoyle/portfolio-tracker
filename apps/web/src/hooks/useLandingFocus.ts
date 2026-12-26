import { useEffect, useRef } from 'react';

/**
 * Focus lands on what has just appeared, unless the person is busy elsewhere on the page; focus on something that holds it
 * (the page itself, where some browsers leave it after a click) is not being busy. The page does not move for it.
 */
export function useLandingFocus<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const active = document.activeElement;
    if (active === null || active.contains(ref.current)) ref.current?.focus({ preventScroll: true });
  }, []);
  return ref;
}
