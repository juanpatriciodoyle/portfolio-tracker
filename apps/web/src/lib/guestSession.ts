import { clearAllDrafts } from './stepDraft';

/** The demo guest's display address. Display only: keep in step with GUEST_DISPLAY_EMAIL in the API. */
const GUEST_EMAIL = 'demo@portfolio.local';

/** Set when a guest's session ended on its own, so the sign-in screen can say so instead of just appearing. */
export const GUEST_ENDED_KEY = 'guest_session_ended';

interface GuestCandidate {
  email?: string | null;
  isGuest?: boolean;
}

export function isGuestUser(user: GuestCandidate | null): boolean {
  return user?.isGuest === true || user?.email === GUEST_EMAIL;
}

/**
 * A guest session is a preview: signing out asks the server to erase the guest's account, with everything in it. It
 * never blocks signing out: if the server cannot be reached, the account is erased within the hour anyway.
 */
export async function endGuestSession(user: GuestCandidate | null, token: string | null): Promise<void> {
  if (!isGuestUser(user) || !token) return;
  try {
    await fetch('/api/auth/demo/end', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
  } catch {
    // Ignored on purpose, see above.
  }
}

/** The refusals that mean this session is over: a demo guest's hour, an account taken off the guest list, or a token past its date. */
const ENDED_CODES: readonly unknown[] = ['GUEST_SESSION_ENDED', 'SESSION_REVOKED', 'SESSION_EXPIRED'];

/**
 * The server says the session is over. It is dropped, with any half-filled form, and the page starts again at the
 * sign-in screen; a guest is told why there. Anything else a server says is left to the caller.
 */
export function leaveEndedSession(status: number, body: unknown): boolean {
  const code = (body as { code?: unknown } | null)?.code;
  if (status !== 401 || !ENDED_CODES.includes(code)) return false;
  try {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
    clearAllDrafts(sessionStorage);
    if (code === 'GUEST_SESSION_ENDED') sessionStorage.setItem(GUEST_ENDED_KEY, '1');
  } catch {
    // Storage can be unavailable: the reload still shows the sign-in screen, because the next request is refused too.
  }
  window.location.reload();
  return true;
}

/** Whether a guest's session just ended on its own. Reading it changes nothing: `clearGuestEndedNotice` is what ends the notice. */
export function peekGuestEndedNotice(): boolean {
  try {
    return sessionStorage.getItem(GUEST_ENDED_KEY) === '1';
  } catch {
    return false;
  }
}

export function clearGuestEndedNotice(): void {
  try {
    sessionStorage.removeItem(GUEST_ENDED_KEY);
  } catch {
    // Storage can be unavailable: the notice may show once more, which is harmless.
  }
}
