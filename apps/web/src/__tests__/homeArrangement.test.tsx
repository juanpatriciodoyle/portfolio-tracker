import '@testing-library/jest-dom';
import { StrictMode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import MotionRoot from '../components/MotionRoot';
import type { HomeSection, ProfileData, TimelineEntryDto } from '../contracts';
import { clearPortfolioCache } from '../hooks/usePortfolio';
import { writeStoredUser } from '../lib/storedUser';
import { makeEntry, makeProfile } from '../test/fixtures';
import { createMemoryStorage } from '../test/memoryStorage';

/*
 * How Home is arranged, as different people meet it and as they move it: the real App over a stand-in server. The sign-in
 * screen and the profile page have tests of their own, so here they are stand-ins. Dragging with a pointer needs a real
 * layout and is checked in a browser; the handles’ keyboard moves are checked here.
 */
vi.mock('../components/LoginModal', () => ({ default: () => <p>sign in</p> }));
vi.mock('../components/profile/ProfilePage', () => ({
  default: ({ onBack }: { onBack: () => void }) => (
    <button type="button" onClick={onBack}>
      back home
    </button>
  ),
}));

const thisYear = new Date().getFullYear();
/** €20,000 in cash: at 4% a year it could pay €66.67 a month, 4% of €1,500 of living costs. */
const server = {
  cash: 20000,
  person: {} as Partial<ProfileData>,
  order: null as HomeSection[] | null,
  home: {} as Partial<TimelineEntryDto>,
  saved: [] as unknown[],
  refuses: false,
  /** Holds back the two readings the month is made of. */
  silent: false,
};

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

const payoutOf = (cash: number) => {
  const pays = Math.round((cash * 100 * 0.04) / 12);
  const costs = 150000;
  return {
    asOf: `${thisYear}-12-26`,
    currency: 'EUR',
    capitalMinor: cash * 100,
    annualYield: 0.04,
    secondSalaryMinor: pays,
    milestones: [{ id: 3, kind: 'LIVING_COST', monthlyCostMinor: costs, capitalNeededMinor: costs * 300, reached: pays >= costs, progress: Math.min(1, pays / costs) }],
    reachedMilestone: null,
    gap: null,
    target: null,
  };
};

async function answer(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const path = new URL(String(input), 'http://localhost').pathname;
  const request = `${init?.method ?? 'GET'} ${path}`;
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const silence = new Promise<Response>(() => undefined);

  switch (request) {
    case 'GET /api/portfolio/stats':
      return json(statsOf(server.cash));
    case 'GET /api/portfolio/history':
      return json({ realFrom: null, points: [] });
    case 'GET /api/transactions':
      return json([]);
    case 'POST /api/transactions':
      // What is recorded leaves the person short, which would put the month first on the next visit.
      server.cash = 30000;
      server.home = { monthlyFixedCostsMinor: 340000, savingsCapacityMinor: -20000, savingsRate: -0.0625 };
      return json({ success: true }, 201);
    case 'GET /api/living-phases/timeline':
      return server.silent ? silence : json({ asOf: `${thisYear}-12-26`, entries: [makeEntry(server.home)] });
    case 'GET /api/insights/second-salary':
      return server.silent ? silence : json(payoutOf(server.cash));
    case 'GET /api/profile':
      return json({ ...makeProfile(server.person), homeOrder: server.order });
    case 'PUT /api/profile/home-order':
      server.saved.push(JSON.parse(String(init?.body)));
      if (server.refuses) return json({ error: 'Server error' }, 500);
      server.order = JSON.parse(String(init?.body)).order;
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

const hero = () => screen.getByRole('region', { name: 'Your portfolio' });
const month = () => screen.findByRole('region', { name: 'Your month' });
const cards = (strip: HTMLElement) => [...strip.querySelectorAll('[data-goal]')].map((card) => card.getAttribute('data-goal'));
/** The sections on screen, top to bottom. */
const order = () => [...document.querySelectorAll('.home-sections > [data-section]')].map((section) => section.getAttribute('data-section'));
const handle = (name: string) => screen.findByRole('button', { name: `Move ${name}` });
const pageText = () => screen.getByRole('main').textContent ?? '';
const timesSaid = (words: string) => pageText().split(words).length - 1;
const USUAL = ['CHART', 'MONTH', 'HOLDINGS', 'CASH', 'HISTORY'];
const MONTH_FIRST = ['MONTH', 'CHART', 'HOLDINGS', 'CASH', 'HISTORY'];

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage({ auth_token: 'token-of-ana' }));
  vi.stubGlobal('sessionStorage', createMemoryStorage());
  vi.stubGlobal('fetch', vi.fn(answer));
  writeStoredUser({ id: 'u1', name: 'Ana', country: 'Spain', isAdmin: false, hasPasskey: false, isGuest: false });
  window.location.hash = '';
  Object.assign(server, { cash: 20000, person: { birthYear: null, employmentStatus: 'EMPLOYEE' }, order: null, home: {}, saved: [], refuses: false, silent: false });
  clearPortfolioCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('how Home starts for a person', () => {
  it('puts what it could pay under the profit for someone whose age nobody knows, with the share leading the month', async () => {
    app();

    await waitFor(() => expect(hero()).toHaveTextContent('Could pay each month€66.67 at 4% a year'));
    const strip = await month();
    expect(cards(strip)).toEqual(['pays', 'keep']);
    expect(strip).toHaveTextContent('4% of your monthly living costs');
    expect(strip).toHaveTextContent('A year of what you keep could add about €68 a month.');
    expect(order()).toEqual(USUAL);
    // One number, one place.
    expect(timesSaid('€66.67')).toBe(1);
  });

  it('leaves Home as it was for someone who says they are 28', async () => {
    server.person = { birthYear: thisYear - 28, employmentStatus: 'EMPLOYEE' };
    app();

    const strip = await month();
    await waitFor(() => expect(strip).toHaveTextContent('€66.67'));
    expect(cards(strip)).toEqual(['keep', 'pays']);
    expect(hero()).not.toHaveTextContent('Could pay each month');
    expect(order()).toEqual(USUAL);
  });

  it('shows the amount first to someone retired, even with costs above their income', async () => {
    server.person = { employmentStatus: 'RETIRED' };
    server.home = { savingsCapacityMinor: -20000, savingsRate: -0.0625 };
    app();

    await waitFor(() => expect(hero()).toHaveTextContent('Could pay each month'));
    expect(await month()).not.toHaveTextContent('could add');
    expect(order()).toEqual(USUAL);
  });

  it('puts the month above the chart for someone whose costs are above their income', async () => {
    server.home = { savingsCapacityMinor: -20000, savingsRate: -0.0625 };
    app();

    const strip = await month();
    await waitFor(() => expect(order()).toEqual(MONTH_FIRST));
    expect(cards(strip)).toEqual(['keep', 'pays']);
    expect(strip).toHaveTextContent('short each month');
    // Nobody short each month is encouraged to put money in.
    expect(strip).not.toHaveTextContent('could add');
    expect(hero()).not.toHaveTextContent('Could pay each month');
  });

  it('moves nothing while someone is looking, and decides again on the next visit', async () => {
    app();
    await waitFor(() => expect(hero()).toHaveTextContent('Could pay each month'));

    fireEvent.click(screen.getByRole('button', { name: 'Log Transaction' }));
    fireEvent.click(screen.getByRole('button', { name: 'Deposit' }));
    fireEvent.change(screen.getByLabelText('Amount deposited'), { target: { value: '10000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save transaction' }));

    const strip = await month();
    await waitFor(() => expect(strip).toHaveTextContent('short each month'));
    expect(order()).toEqual(USUAL);

    fireEvent.click(screen.getByRole('button', { name: 'Profile and living phases' }));
    fireEvent.click(await screen.findByRole('button', { name: 'back home' }));
    await waitFor(() => expect(order()).toEqual(MONTH_FIRST));
    expect(hero()).not.toHaveTextContent('Could pay each month');
  });
});

describe('moving Home’s sections', () => {
  it('moves a section from its handle with the arrows, says where it went, and saves the order', async () => {
    app();
    const holdings = await handle('Holdings');
    expect(holdings).toHaveAccessibleDescription('Drag it, or use the up and down arrow keys.');

    holdings.focus();
    fireEvent.keyDown(holdings, { key: 'ArrowUp' });

    expect(order()).toEqual(['CHART', 'HOLDINGS', 'MONTH', 'CASH', 'HISTORY']);
    expect(holdings).toHaveFocus();
    expect(screen.getByText('Holdings, now 2 of 5.')).toBeInTheDocument();
    await waitFor(() => expect(server.saved).toEqual([{ order: ['CHART', 'HOLDINGS', 'MONTH', 'CASH', 'HISTORY'] }]));

    fireEvent.keyDown(holdings, { key: 'End' });
    expect(order()).toEqual(['CHART', 'MONTH', 'CASH', 'HISTORY', 'HOLDINGS']);
    fireEvent.keyDown(holdings, { key: 'ArrowDown' });
    await waitFor(() => expect(server.saved).toHaveLength(2));
  });

  it('keeps the person’s order over the usual one, and over what the figures would put first', async () => {
    server.order = ['HISTORY', 'CHART', 'MONTH', 'HOLDINGS', 'CASH'];
    server.home = { savingsCapacityMinor: -20000, savingsRate: -0.0625 };
    app();

    await month();
    await waitFor(() => expect(order()).toEqual(['HISTORY', 'CHART', 'MONTH', 'HOLDINGS', 'CASH']));
    expect(server.saved).toEqual([]);
  });

  it('takes a move back when it cannot be saved, and says so', async () => {
    server.refuses = true;
    app();

    fireEvent.keyDown(await handle('Cash and allocation'), { key: 'Home' });

    expect(await screen.findByRole('alert')).toHaveTextContent('The new order was not saved.');
    expect(order()).toEqual(USUAL);
  });

  it('gives every section a handle, and only a handle moves it', async () => {
    app();
    await month();

    for (const name of ['Value over time', 'Your month', 'Holdings', 'Cash and allocation', 'Transaction History']) expect(await handle(name)).toBeInTheDocument();
    expect(document.querySelectorAll('.home-sections > [tabindex="0"]')).toHaveLength(0);
  });

  it('opens in the order it had last time, holding the month’s place while it is read', async () => {
    localStorage.setItem('home.first', JSON.stringify({ user: 'u1', first: 'MONTH' }));
    server.silent = true;
    app();

    await waitFor(() => expect(document.querySelector('.goals-strip--waiting')).toBeInTheDocument());
    expect(order()).toEqual(MONTH_FIRST);
  });

  it('holds the amount’s place under the profit while it is read', async () => {
    localStorage.setItem('home.first', JSON.stringify({ user: 'u1', first: 'PAYS' }));
    server.silent = true;
    app();

    await waitFor(() => expect(document.querySelector('.hero__payout')).toHaveAttribute('aria-hidden', 'true'));
  });

  it('takes nothing remembered for someone else, and forgets it all at sign-out', async () => {
    localStorage.setItem('home.first', JSON.stringify({ user: 'u9', first: 'MONTH' }));
    localStorage.setItem('home.order', JSON.stringify({ user: 'u9', order: ['HISTORY', 'CHART'] }));
    server.order = ['CASH', 'CHART', 'MONTH', 'HOLDINGS', 'HISTORY'];
    app();

    await waitFor(() => expect(order()[0]).toBe('CASH'));
    await waitFor(() => expect(JSON.parse(localStorage.getItem('home.order') as string)).toEqual({ user: 'u1', order: server.order }));

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(localStorage.getItem('home.first')).toBeNull();
    expect(localStorage.getItem('home.order')).toBeNull();
  });
});
