import { clearAllDrafts } from './stepDraft';

/** Where this browser keeps the token the server issued, and who it was issued to. */
export const TOKEN_KEY = 'auth_token';
export const USER_KEY = 'auth_user';

/** Ends the session on this device: the token, the person and any half-filled form, which holds personal answers. */
export function clearSession(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    clearAllDrafts(sessionStorage);
  } catch {
    // Storage can be unavailable: then nothing was kept that could be read back.
  }
}
