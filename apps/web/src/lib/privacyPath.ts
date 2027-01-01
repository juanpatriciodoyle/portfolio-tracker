import { PROFILE_PATH } from '../hooks/useHashRoute';

/** Real paths, not `#/` routes: anyone can open them without signing in. The privacy one is the address given to Google. */
export const PRIVACY_PATH = '/privacy';
export const TERMS_PATH = '/terms';

export type Page = 'app' | 'privacy' | 'terms' | 'notFound';

/**
 * Which page an address is. `route` is what `useHashRoute` reads: inside the app only `/` and the profile exist. A hash
 * that is no route (`#main-content`) is a place on the page.
 */
export function pageAt(pathname: string, route: string): Page {
  const path = pathname.replace(/\/+$/, '');
  if (path === PRIVACY_PATH) return 'privacy';
  if (path === TERMS_PATH) return 'terms';
  const known = !route.startsWith('/') || route === '/' || route === PROFILE_PATH;
  return path === '' && known ? 'app' : 'notFound';
}
