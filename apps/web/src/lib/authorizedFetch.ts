import { TOKEN_KEY } from './session';

/** Storage can throw (private modes, blocked cookies): no token then simply means signed out. */
export function readAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

/** Keeps the session the server just issued. Storage can throw: the person is then simply asked to sign in again next time. */
export function storeAuthToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // See above.
  }
}
