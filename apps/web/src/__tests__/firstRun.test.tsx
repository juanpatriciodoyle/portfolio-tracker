import '@testing-library/jest-dom';
import { StrictMode } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import MotionRoot from '../components/MotionRoot';
import { writeStoredUser } from '../lib/storedUser';
import { clearPortfolioCache } from '../hooks/usePortfolio';
import { makeEntry, makeProfile, makeSecondSalary } from '../test/fixtures';
import { createMemoryStorage } from '../test/memoryStorage';

/*
 * Home as a new account meets it: the real App with a stand-in server. The sign-in screen, the profile page and the three
 * questions have tests of their own, so here they are stand-ins.
 */
vi.mock('../components/LoginModal', () => ({
  default: ({ onSuccess }: { onSuccess: (user: unknown) => void }) => (
    <button type="button" onClick={() => onSuccess({ id: 'u2', name: 'Bo', country: 'Spain', isAdmin: false, hasPasskey: false, isGuest: false })}>
      sign in as Bo
    </button>
  ),
}));
vi.mock('../components/profile/ProfilePage', () => ({
  default: ({ onLogTransaction }: { onLogTransaction: () => void }) => (
    <button type="button" onClick={onLogTransaction}>
      log from the profile
    </button>
  ),
}));
vi.mock('../components/profile/OnboardingWizard', () => ({
  default: ({ onFinished }: { onFinished: () => void }) => (
    <div role="dialog" aria-label="questions">
      <button
        type="button"
        onClick={() => {
          server.home = true;
          onFinished();
        }}
      >
        finish
      </button>
    </div>
  ),
}));

/** What the stand-in server holds: whether a deposit was recorded and whether a home is lived in. */
const server = { cash: 0, home: false, requests: [] as string[] };

const statsOf = (cash: number) => ({
  netWorth: cash,
  realNetWorth: cash,
  cashBalance: cash,
  moneyPutIn: cash,
  openInvestedValue: 0,
  openMarketValue: 0,
  soldProfit: 0,
  openProfit: 0,
  realSoldProfit: 0,
  realOpenProfit: 0,
  dividends: 0,
  pricesAvailable: true,
  totalProfit: 0,
  allTimeRoiPercent: 0,
  realProfitEuros: 0,
  realRoiPercent: 0,
  country: 'Spain',
  baseCurrency: 'EUR',
  breakdowns: { regions: [], sectors: [], assetClasses: [] },
  positions: [],
  soldAssets: [],
});

async function answer(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const path = new URL(String(input), 'http://localhost').pathname;
  const request = `${init?.method ?? 'GET'} ${path}`;
  server.requests.push(request);
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  switch (request) {
    case 'GET /api/portfolio/stats':
      return json(statsOf(server.cash));
    case 'GET /api/portfolio/history':
      return json({ realFrom: null, points: [] });
    case 'POST /api/transactions':
      server.cash = 500;
      return json({ success: true }, 201);
    case 'GET /api/transactions':
      return json([]);
    case 'GET /api/living-phases/timeline':
      return json({ asOf: '2026-12-26', entries: server.home ? [makeEntry()] : [] });
    case 'GET /api/living-phases':
      return json({ phases: [] });
    case 'GET /api/insights/second-salary':
      return json(makeSecondSalary({ capitalMinor: server.cash * 100, secondSalaryMinor: 167, target: null }));
    case 'GET /api/profile':
      return json(makeProfile({ fullName: null }));
    default:
      return json({ error: `unexpected ${request}` }, 404);
  }
}

const app = () =>
  render(
    <StrictMode>
      <MotionRoot>
        <App />
      </MotionRoot>
    </StrictMode>,
  );

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const heading = (name: string | RegExp) => screen.findByRole('heading', { name });
const header = () => within(screen.getByRole('banner'));
const HAVE = 'What do you have today?';
const MONTH = /How much of your month could/;

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage({ auth_token: 'token-of-ana' }));
  vi.stubGlobal('sessionStorage', createMemoryStorage());
  vi.stubGlobal('fetch', vi.fn(answer));
  // A browser that can save a passkey, so the offer of one can be seen to wait.
  vi.stubGlobal('PublicKeyCredential', class {});
  writeStoredUser({ id: 'u1', name: 'Ana', country: 'Spain', isAdmin: false, hasPasskey: false, isGuest: false });
  window.location.hash = '';
  server.cash = 0;
  server.home = false;
  server.requests = [];
  clearPortfolioCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Home for a new account', () => {
  it('greets with one card and nothing that opens by itself, under a quiet header', async () => {
    app();

    expect(await heading(HAVE)).toHaveFocus();
    expect(screen.getByRole('img', { name: 'Step 1 of 2' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1);
    expect(header().queryByRole('button', { name: 'Log Transaction' })).not.toBeInTheDocument();
    expect(header().queryByRole('switch')).not.toBeInTheDocument();
    expect(header().queryByRole('button', { name: /passkey/i })).not.toBeInTheDocument();
    for (const name of ['Language', 'Profile and living phases', 'Sign out']) expect(header().getByRole('button', { name })).toBeInTheDocument();
  });

  it('lets both steps be put off, sending nothing and showing no figure', async () => {
    app();
    await heading(HAVE);

    click('Skip for now');
    expect(await heading(MONTH)).toHaveFocus();
    expect(screen.getByRole('img', { name: 'Step 2 of 2' })).toBeInTheDocument();
    click('Skip for now');

    await waitFor(() => expect(screen.queryByRole('region', { name: 'Getting started' })).not.toBeInTheDocument());
    for (const line of ['Skipped: what you have', 'Skipped: your month']) expect(screen.getByText(line)).toBeInTheDocument();
    expect(screen.getByRole('main').textContent).not.toMatch(/\d/);
    expect(server.requests.filter((request) => !request.startsWith('GET '))).toEqual([]);
    // Nothing is being asked any more: the passkey offer may show, while the account stays quiet otherwise.
    expect(header().getByRole('button', { name: /passkey/i })).toBeInTheDocument();
    expect(header().queryByRole('button', { name: 'Log Transaction' })).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Add it' })[0]);
    expect(await heading(HAVE)).toHaveFocus();
    expect(screen.queryByText('Skipped: what you have')).not.toBeInTheDocument();
  });

  it('remembers across a refresh what was put off', async () => {
    const first = app();
    await heading(HAVE);
    click('Skip for now');
    await heading(MONTH);
    first.unmount();

    app();
    expect(await heading(MONTH)).toBeInTheDocument();
    expect(screen.getByText('Skipped: what you have')).toBeInTheDocument();
  });

  it('takes the first cash, shows the figures, then asks about the month and ends with the monthly figures', async () => {
    app();
    await heading(HAVE);
    click('Cash');
    fireEvent.change(screen.getByLabelText('Amount, in euros'), { target: { value: '500' } });
    click('Save transaction');

    expect(await heading('Your cash is in. How much of your month could it cover?')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Your portfolio' })).toBeInTheDocument();
    expect(header().getByRole('button', { name: 'Log Transaction' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Your month' })).not.toBeInTheDocument();

    await waitFor(() => expect(server.requests).toContain('GET /api/profile'));
    click('Tell us about yourself');
    fireEvent.click(await screen.findByRole('button', { name: 'finish' }));

    const month = await screen.findByRole('region', { name: 'Your month' });
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Getting started' })).not.toBeInTheDocument());
    expect(month).toHaveTextContent('What you keep');
    // It sits where the card was, ahead of the chart.
    expect(month.closest('.home__lead')).not.toBeNull();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the real fixed costs and asks what you have when the home came first', async () => {
    server.home = true;
    app();

    await heading(HAVE);
    expect(screen.getByText('Your fixed costs come to €1,500 a month.')).toBeInTheDocument();
    // The home is one card passed, so this is the second of two, and the first mark is the filled one.
    const marks = screen.getByRole('img', { name: 'Step 2 of 2' }).children;
    expect([...marks].map((mark) => mark.hasAttribute('data-done'))).toEqual([true, false]);
    expect(screen.queryByRole('region', { name: 'Your month' })).not.toBeInTheDocument();
  });

  it('never puts a dialog over the card: logging from the profile comes back to it', async () => {
    app();
    await heading(HAVE);
    click('Skip for now');
    await heading(MONTH);
    click('Profile and living phases');
    fireEvent.click(await screen.findByRole('button', { name: 'log from the profile' }));

    expect(await heading(HAVE)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the next person nothing of the one who signed out', async () => {
    server.cash = 500;
    server.home = true;
    app();
    // A returning account: its figures, and its monthly ones where they always are.
    const month = await screen.findByRole('region', { name: 'Your month' });
    expect(month.closest('.home__lead')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Getting started' })).not.toBeInTheDocument();

    click('Sign out');
    server.cash = 0;
    server.home = false;
    click('sign in as Bo');

    expect(screen.queryByText(/€/)).not.toBeInTheDocument();
    await heading(HAVE);
    expect(screen.queryByText(/€/)).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Your month' })).not.toBeInTheDocument();
  });
});
