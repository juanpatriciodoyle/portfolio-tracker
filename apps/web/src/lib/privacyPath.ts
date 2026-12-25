/** A real path, not a `#/` route: it is the address given to Google, and anyone can open it without signing in. */
export const PRIVACY_PATH = '/privacy';

export const isPrivacyPath = (pathname: string): boolean => pathname.replace(/\/+$/, '') === PRIVACY_PATH;
