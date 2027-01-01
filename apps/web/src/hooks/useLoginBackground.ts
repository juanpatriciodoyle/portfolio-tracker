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

/** Which background the sign-in screen draws, while the new one is on trial: the current one until it is switched. */
export function useLoginBackground() {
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

  return { background: choice, toggle };
}
