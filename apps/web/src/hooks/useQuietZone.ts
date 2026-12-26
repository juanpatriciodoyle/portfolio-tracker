import { useCallback, useEffect, useRef } from 'react';

/** Where the person is signing in. While they are there, nothing behind it moves. */
const QUIET_ZONES = '.login__card, .login__language';

const inQuietZone = (target: EventTarget | null): boolean => target instanceof Element && target.closest(QUIET_ZONES) !== null;

/** Focus moved there with the keyboard. A click also focuses a button, and must not hold the scene once the pointer leaves. */
function keyboardIsThere(): boolean {
  const focused = document.activeElement;
  if (!focused || !inQuietZone(focused)) return false;
  try {
    return focused.matches(':focus-visible');
  } catch {
    return true;
  }
}

/**
 * Answers, at any moment, whether the pointer is over the ways in or the keyboard is in them. `onChange` hears of it as
 * the pointer or the focus moves. It renders nothing.
 */
export function useQuietZone(onChange?: (quiet: boolean) => void): () => boolean {
  const pointerIsThere = useRef(false);
  const listener = useRef(onChange);
  useEffect(() => {
    listener.current = onChange;
  });

  useEffect(() => {
    const tell = () => listener.current?.(pointerIsThere.current || keyboardIsThere());
    const note = (event: PointerEvent) => {
      pointerIsThere.current = inQuietZone(event.target);
      tell();
    };
    window.addEventListener('pointerover', note, { passive: true });
    document.addEventListener('focusin', tell);
    document.addEventListener('focusout', tell);
    return () => {
      window.removeEventListener('pointerover', note);
      document.removeEventListener('focusin', tell);
      document.removeEventListener('focusout', tell);
    };
  }, []);

  return useCallback(() => pointerIsThere.current || keyboardIsThere(), []);
}
