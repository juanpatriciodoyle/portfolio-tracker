import { useState } from 'react';

export type LoginBackground = 'current' | 'sea';

const STORAGE_KEY = 'login.background';

function remembered(): LoginBackground {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'sea' ? 'sea' : 'current';
  } catch {
    return 'current';
  }
}

/**
 * Which background the sign-in screen draws, while the new one is on trial. Only a development build can choose it:
 * visitors get the current one.
 */
export function useLoginBackground() {
  const canChoose = import.meta.env.DEV;
  const [choice, setChoice] = useState(remembered);

  const toggle = () => {
    const next: LoginBackground = choice === 'sea' ? 'current' : 'sea';
    setChoice(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Blocked storage: the choice lasts until the page is left.
    }
  };

  return { canChoose, background: canChoose ? choice : 'current', toggle };
}
