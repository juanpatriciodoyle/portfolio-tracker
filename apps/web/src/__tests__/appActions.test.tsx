import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import MotionRoot from '../components/MotionRoot';
import { clearPortfolioCache } from '../hooks/usePortfolio';
import { recallUser, rememberUser } from '../lib/rememberedUser';
import { writeStoredUser } from '../lib/storedUser';
import { makeHistory, makeOverview, makePosition, makeProfile, makeSecondSalary, transactionPage } from '../test/fixtures';
import { createMemoryStorage } from '../test/memoryStorage';

// The app's own wiring over a stand-in server; the screens it opens have tests of their own.
vi.mock('../components/LoginModal', () => ({ default: () => <p>the sign-in screen</p> }));
vi.mock('../components/profile/ProfilePage', () => ({
  default: (props: { onBack: () => void; onLogTransaction: () => void; onAccountDeleted: () => void }) => (
    <div>
      <button type="button" onClick={props.onBack}>
        back home
      </button>
      <button type="button" onClick={props.onLogTransaction}>
        log from the profile
      </button>
      <button type="button" onClick={props.onAccountDeleted}>
        account deleted
      </button>
    </div>
  ),
}));
vi.mock('../components/InflationSettingsModal', () => ({
  default: ({ currentCountry, onClose }: { currentCountry: string; onClose: () => void }) => (
    <button type="button" onClick={onClose}>
      inflation of {currentCountry}
    </button>
  ),
}));
vi.mock('../lib/passkeys', async (original) => ({
  ...(await original<typeof import('../lib/passkeys')>()),
  mayAddPasskey: () => true,
  addPasskey: vi.fn().mockResolvedValue(undefined),
}));

const overview = makeOverview({ netWorth: 2000, realNetWorth: 1800, cashBalance: 100, totalProfit: 300, realProfitEuros: 100, positions: [makePosition()] });

async function answer(input: RequestInfo | URL): Promise<Response> {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  switch (new URL(String(input), 'http://localhost').pathname) {
    case '/api/portfolio/stats':
      return json(overview);
    case '/api/portfolio/history':
      return json(makeHistory());
    case '/api/transactions':
      return json(transactionPage([], String(input)));
    case '/api/living-phases/timeline':
      return json({ asOf: '2026-12-26', entries: [] });
    case '/api/living-phases':
      return json({ phases: [] });
    case '/api/insights/second-salary':
      return json(makeSecondSalary());
    case '/api/profile':
      return json(makeProfile());
    default:
      return json({ error: 'not here' }, 404);
  }
}

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const signedIn = async () => {
  render(
    <MotionRoot>
      <App />
    </MotionRoot>,
  );
  await screen.findByRole('button', { name: 'Log Transaction' });
};
const gone = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

beforeEach(() => {
  clearPortfolioCache();
  vi.stubGlobal('localStorage', createMemoryStorage({ auth_token: 'tok' }));
  vi.stubGlobal('sessionStorage', createMemoryStorage());
  vi.stubGlobal('fetch', answer);
  window.location.hash = '';
  writeStoredUser({ id: 'u1', name: 'Ana', email: 'ana@example.com', country: 'Spain', isAdmin: false, hasPasskey: false, isGuest: false });
});

afterEach(() => {
  window.location.hash = '';
  vi.unstubAllGlobals();
});

describe('the top bar on home', () => {
  it('opens the transaction dialog and closes it again', async () => {
    await signedIn();
    click('Log Transaction');
    const dialog = screen.getByRole('dialog', { name: 'Log Transaction' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await gone();
  });

  it('turns the inflation view on and off, and opens the country settings', async () => {
    await signedIn();
    const toggle = screen.getByRole('switch', { name: 'Adjust for inflation' });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'false');

    click(/Inflation: Spain/);
    fireEvent.click(await screen.findByRole('button', { name: 'inflation of Spain' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'inflation of Spain' })).not.toBeInTheDocument());
  });

  it('remembers an added passkey, so the key is not offered again', async () => {
    await signedIn();
    fireEvent.click(await screen.findByRole('button', { name: 'Add a passkey' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Add a passkey' })).not.toBeInTheDocument());
    expect(JSON.parse(localStorage.getItem('auth_user') as string).hasPasskey).toBe(true);
  });

  it('signs out to the sign-in screen, leaving nothing of the session on the device', async () => {
    await signedIn();
    click('Sign out');
    expect(await screen.findByText('the sign-in screen')).toBeInTheDocument();
    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(localStorage.getItem('auth_user')).toBeNull();
  });
});

describe('from the profile', () => {
  const openProfile = async () => {
    await signedIn();
    window.location.hash = '#/profile';
    await screen.findByRole('button', { name: 'back home' });
  };

  it('goes back home', async () => {
    await openProfile();
    click('back home');
    expect(await screen.findByRole('button', { name: 'Log Transaction' })).toBeInTheDocument();
  });

  it('goes home with the transaction dialog open', async () => {
    await openProfile();
    click('log from the profile');
    expect(await screen.findByRole('dialog', { name: 'Log Transaction' })).toBeInTheDocument();
  });

  it('forgets who it was once the account is deleted', async () => {
    rememberUser({ id: 'u1', name: 'Ana', email: 'ana@example.com' });
    await openProfile();
    click('account deleted');
    expect(await screen.findByText('the sign-in screen')).toBeInTheDocument();
    expect(recallUser('u1')).toBeNull();
    expect(localStorage.getItem('auth_token')).toBeNull();
  });
});
