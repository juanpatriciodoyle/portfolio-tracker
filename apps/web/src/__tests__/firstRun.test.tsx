import '@testing-library/jest-dom';
import { StrictMode } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import MotionRoot from '../components/MotionRoot';
import { clearPortfolioCache } from '../hooks/usePortfolio';
import { writeStoredUser } from '../lib/storedUser';
import { makeEntry, makePhase, makeProfile, makeSecondSalary } from '../test/fixtures';
import { createMemoryStorage } from '../test/memoryStorage';
import { chooseCountry, clickContinue } from '../test/wizardHelpers';

/*
 * The first run as a new account meets it: the real App, with the real questions, over a stand-in server. The sign-in
 * screen and the profile page have tests of their own, so here they are stand-ins.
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
      return json({ phases: server.home ? [makePhase()] : [] });
    case 'POST /api/living-phases':
      server.home = true;
      return json({ id: 'p1' }, 201);
    case 'GET /api/insights/second-salary':
      return json(makeSecondSalary({ capitalMinor: server.cash * 100, secondSalaryMinor: 167, target: null }));
    case 'GET /api/profile':
      return json(makeProfile({ fullName: null }));
    case 'PUT /api/profile':
      return new Response(null, { status: 204 });
    default:
      return json({ error: `not in this test: ${request}` }, 404);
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

const asUser = (isAdmin = false) => writeStoredUser({ id: 'u1', name: 'Ana', country: 'Spain', isAdmin, hasPasskey: false, isGuest: false });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const heading = (name: string | RegExp) => screen.findByRole('heading', { name });
const header = () => within(screen.getByRole('banner'));
const firstRun = () => screen.getByRole('dialog', { name: 'Getting started' });
const progress = () => within(firstRun()).getByRole('progressbar').getAttribute('aria-valuetext');
const gone = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
const firstSection = () => document.querySelector('.home-sections > [data-section]') as HTMLElement;
const HAVE = 'What do you have today?';
const WHERE = 'Where do you live?';

async function saveCash() {
  await heading(HAVE);
  click('Cash');
  fireEvent.change(screen.getByLabelText('Amount, in euros'), { target: { value: '500' } });
  click('Save transaction');
  await heading(WHERE);
}

async function answerTheQuestions() {
  await chooseCountry('Country', 'spa', /Spain/);
  fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Madrid' } });
  clickContinue();
  clickContinue();
  click('Finish');
}

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage({ auth_token: 'token-of-ana' }));
  vi.stubGlobal('sessionStorage', createMemoryStorage());
  vi.stubGlobal('fetch', vi.fn(answer));
  // A browser that can save a passkey, so the offer of one can be seen to wait.
  vi.stubGlobal('PublicKeyCredential', class {});
  asUser();
  window.location.hash = '';
  server.cash = 0;
  server.home = false;
  server.requests = [];
  clearPortfolioCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the first run of a new account', () => {
  it('is one dialog over a quiet Home, whose first step cannot be put off or closed', async () => {
    app();

    const question = await heading(HAVE);
    // The focus follows the question's arrival, a moment after it is in the page.
    await waitFor(() => expect(question).toHaveFocus());
    const dialog = firstRun();
    expect(dialog.parentElement).toHaveClass('dialog-backdrop--calm');
    expect(progress()).toBe('Step 1 of 4: What you have');
    expect(within(dialog).queryByRole('button', { name: /skip|close/i })).not.toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    fireEvent.mouseDown(dialog.parentElement as HTMLElement);
    expect(firstRun()).toBeInTheDocument();
    // Leaving the app and changing its language stay possible.
    for (const name of ['Language', 'Sign out']) expect(within(dialog).getByRole('button', { name })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Analytics' })).not.toBeInTheDocument();
    expect(header().queryByRole('button', { name: 'Log Transaction' })).not.toBeInTheDocument();
    expect(header().queryByRole('switch')).not.toBeInTheDocument();
    expect(header().queryByRole('button', { name: /passkey/i })).not.toBeInTheDocument();
  });

  it('links to the profile, where the account can be deleted', async () => {
    app();
    await heading(HAVE);

    fireEvent.click(within(firstRun()).getByRole('button', { name: 'Profile and living phases' }));

    expect(await screen.findByRole('button', { name: 'log from the profile' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('offers the administrator the way to Analytics, whatever their own account holds', async () => {
    asUser(true);
    app();
    await heading(HAVE);
    expect(within(firstRun()).getByRole('button', { name: 'Analytics' })).toBeInTheDocument();
  });

  it('goes on in the same dialog, fitted to what was saved, and ends with the monthly figures', async () => {
    app();
    const dialog = (await heading(HAVE)).closest('[role="dialog"]');
    await saveCash();

    expect(screen.getAllByRole('dialog')).toEqual([dialog]);
    expect(screen.getByText('Your cash is in. Three quick questions show how much of your month it could cover.')).toBeInTheDocument();
    expect(progress()).toBe('Step 2 of 4: Where');
    // Behind the dialog, Home already shows the figures.
    expect(screen.getByRole('region', { name: 'Your portfolio' })).toBeInTheDocument();

    await answerTheQuestions();

    await gone();
    const month = await screen.findByRole('region', { name: 'Your month' });
    expect(month).toHaveTextContent('What you keep');
    // In this first session it is the first section under the two main figures, ahead of the chart.
    expect(firstSection()).toContainElement(month);
    expect(server.requests).toContain('POST /api/living-phases');
  });

  it('lets the questions be put off, keeping one line that brings them back', async () => {
    app();
    await saveCash();
    click('Skip for now');

    await gone();
    expect(screen.getByText('Skipped: your month')).toBeInTheDocument();
    expect(server.requests).not.toContain('POST /api/living-phases');
    expect(header().getByRole('button', { name: /passkey/i })).toBeInTheDocument();

    click('Add it');
    await heading(WHERE);
    fireEvent.keyDown(firstRun(), { key: 'Escape' });
    await gone();
    expect(screen.getByText('Skipped: your month')).toBeInTheDocument();
  });

  it('remembers across a refresh that the questions were put off', async () => {
    const first = app();
    await saveCash();
    click('Skip for now');
    await gone();
    first.unmount();

    app();
    expect(await screen.findByText('Skipped: your month')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the real fixed costs and asks what you have when the home came first', async () => {
    server.home = true;
    app();

    await heading(HAVE);
    expect(screen.getByText('Your fixed costs come to €1,500 a month.')).toBeInTheDocument();
    // The three questions are done already, so what is left comes last.
    expect(progress()).toBe('Step 4 of 4: What you have');
  });

  it('never opens a second dialog: logging from the profile comes back to the first run', async () => {
    window.location.hash = '#/profile';
    app();
    fireEvent.click(await screen.findByRole('button', { name: 'log from the profile' }));

    await heading(HAVE);
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });

  it('can be left by signing out from the dialog itself', async () => {
    app();
    await heading(HAVE);
    fireEvent.click(within(firstRun()).getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('button', { name: 'sign in as Bo' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the next person nothing of the one who signed out', async () => {
    server.cash = 500;
    server.home = true;
    app();
    // A returning account: no first run, and its monthly figures where they always are, after the chart.
    const month = await screen.findByRole('region', { name: 'Your month' });
    expect(firstSection()).not.toContainElement(month);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    click('Sign out');
    server.cash = 0;
    server.home = false;
    click('sign in as Bo');

    expect(screen.queryByText(/€/)).not.toBeInTheDocument();
    await heading(HAVE);
    expect(screen.queryByRole('region', { name: 'Your month' })).not.toBeInTheDocument();
    expect(within(screen.getByRole('main')).queryByText(/€/)).not.toBeInTheDocument();
  });
});
