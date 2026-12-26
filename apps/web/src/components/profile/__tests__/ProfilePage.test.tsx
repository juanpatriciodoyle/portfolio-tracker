import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { ENCRYPTION_NOT_CONFIGURED, type BillingRecordDto, type LivingPhaseDto, type ProfileData, type TimelineEntryDto } from '../../../contracts';
import { GlideContext } from '../../../hooks/useGlide';
import * as client from '../../../lib/apiClient';
import { ApiError, type RequestOptions } from '../../../lib/apiClient';
import { REDUCED_MOTION_QUERY } from '../../../lib/prefersReducedMotion';
import { makeBill, makeCapitalHorizon, makeEntry, makePhase, makeProfile, makeSecondSalary, makeUsageAnalytics } from '../../../test/fixtures';
import { chooseCountry, clickContinue } from '../../../test/wizardHelpers';
import ProfilePage from '../ProfilePage';

vi.mock('../../../lib/apiClient', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../lib/apiClient')>();
  return { ...actual, apiRequest: vi.fn(), apiCommand: vi.fn() };
});

type RequestFn = (path: string, schema: unknown, options?: RequestOptions) => Promise<unknown>;
type CommandFn = (path: string, options: RequestOptions) => Promise<void>;
const apiRequest = client.apiRequest as unknown as Mock<RequestFn>;
const apiCommand = client.apiCommand as unknown as Mock<CommandFn>;

const madrid = makePhase({ id: 'p1', name: 'Madrid', startDate: '2022-09-01', endDate: null });
const lisbon = makePhase({
  id: 'p2',
  name: 'Lisbon',
  city: 'Lisbon',
  countryCode: 'PT',
  startDate: '2020-01-01',
  endDate: '2022-08-31',
  fixedCosts: [],
});
const madridEntry = makeEntry({ phaseId: 'p1', name: 'Madrid', status: 'current' });
const lisbonEntry = makeEntry({
  phaseId: 'p2',
  name: 'Lisbon',
  city: 'Lisbon',
  countryCode: 'PT',
  startDate: '2020-01-01',
  endDate: '2022-08-31',
  status: 'past',
  monthlyFixedCostsMinor: 125000,
});

/** A compared home as the server sends it, with the given fixed costs. */
const figuresOf = (entry: TimelineEntryDto, monthlyFixedCostsMinor: number) => ({
  phaseId: entry.phaseId,
  monthlyIncomeMinor: entry.monthlyIncomeMinor,
  monthlyFixedCostsMinor,
  savingsCapacityMinor: entry.monthlyIncomeMinor - monthlyFixedCostsMinor,
  fixedCostsByCategoryMinor: entry.fixedCostsByCategoryMinor,
});

interface World {
  profile: ProfileData;
  phases: LivingPhaseDto[];
  entries: TimelineEntryDto[];
  records: BillingRecordDto[];
  failures: Record<string, Error>;
}

/** A tiny fake server. `failures` maps "METHOD /path" (GET has no method prefix) to an error. */
function serve(initial: Partial<World> = {}) {
  const world: World = {
    profile: makeProfile(),
    phases: [madrid, lisbon],
    entries: [madridEntry, lisbonEntry],
    records: [],
    failures: {},
    ...initial,
  };
  apiRequest.mockImplementation(async (path, _schema, options) => {
    const route = path.split('?')[0];
    const key = options?.method && options.method !== 'GET' ? `${options.method} ${route}` : route;
    if (world.failures[key]) throw world.failures[key];
    if (key === '/api/profile') return world.profile;
    if (key === '/api/living-phases') return { phases: world.phases };
    if (key === '/api/living-phases/timeline') return { asOf: '2026-10-31', entries: world.entries };
    if (key === '/api/insights/second-salary') return makeSecondSalary();
    if (key === '/api/insights/capital-horizon') return makeCapitalHorizon();
    if (key === '/api/admin/analytics') return makeUsageAnalytics();
    if (key === 'POST /api/living-phases') return { id: 'new-phase' };
    if (key === '/api/billing-records') return { records: world.records };
    if (key === 'POST /api/billing-records') return { id: 'new-bill' };
    if (key === '/api/living-phases/compare') {
      // What the server answers when Lisbon is kept in dollars: both homes in Madrid's euros.
      return {
        comparable: true,
        currency: 'EUR',
        homes: [figuresOf(world.entries.find((entry) => entry.phaseId === 'p2')!, 100000), figuresOf(world.entries.find((entry) => entry.phaseId === 'p1')!, 150000)],
        rateSources: [{ currency: 'USD', source: 'ECB' }],
      };
    }
    throw new Error(`unexpected request ${key}`);
  });
  return world;
}

function renderPage(isAdmin = false, extra: Partial<React.ComponentProps<typeof ProfilePage>> = {}) {
  const onBack = vi.fn();
  const onSignedOut = vi.fn();
  const onLogTransaction = vi.fn();
  render(<ProfilePage onBack={onBack} onSignedOut={onSignedOut} isAdmin={isAdmin} accountName="Joe Doyle" onLogTransaction={onLogTransaction} {...extra} />);
  return { onBack, onSignedOut, onLogTransaction };
}

/** Throws until the card is on screen, so `waitFor` can retry while data is still loading. */
function cardFor(name: string) {
  const card = screen
    .queryAllByRole('article')
    .find((candidate) => within(candidate).queryByRole('heading', { level: 3, name: new RegExp(name) }) !== null);
  if (!card) throw new Error(`No card for "${name}" yet`);
  return card;
}

beforeEach(() => {
  sessionStorage.clear(); // wizards keep drafts there
  apiRequest.mockReset();
  apiCommand.mockReset();
  apiCommand.mockResolvedValue(undefined);
});

describe('ProfilePage loading', () => {
  it('shows the profile and the phases, where you live now first', async () => {
    serve();
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Living phases' })).toBeInTheDocument();
    expect(screen.getByText('Juan Doyle')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(['🇪🇸 Madrid', '🇵🇹 Lisbon']);
  });

  it('invites the first living phase when there are none', async () => {
    serve({ phases: [], entries: [] });
    renderPage();

    expect(await screen.findByText('Where have you lived?')).toBeInTheDocument();

    expect(screen.queryByRole('button', { name: 'Add living phase' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add your first living phase' }));
    expect(screen.getByRole('dialog', { name: 'Add a living phase' })).toBeInTheDocument();
    await chooseCountry('Country', 'por', /Portugal/);
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Porto' } });
    clickContinue();
    expect(screen.getByLabelText('Still living here')).toBeChecked();
  });

  it('goes back to the dashboard', async () => {
    serve();
    const { onBack } = renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });

    fireEvent.click(screen.getByRole('button', { name: /Dashboard/ }));

    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('lets the person sign out without going back to Home first', () => {
    serve();
    const { onBack, onSignedOut } = renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(onSignedOut).toHaveBeenCalledTimes(1);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('offers to sign in again when the session has ended', async () => {
    serve({ failures: { '/api/profile': new ApiError(401, 'Access denied', null), '/api/living-phases': new ApiError(401, 'Access denied', null) } });
    const { onSignedOut } = renderPage();

    expect(await screen.findByText(/Your session has ended/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in again' }));

    expect(onSignedOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('heading', { name: 'Living phases' })).not.toBeInTheDocument();
  });

  it('tells a developer which setting is missing when the server has no encryption key', async () => {
    const unavailable = new ApiError(503, 'Profile encryption is not configured', {
      error: 'Profile encryption is not configured',
      code: ENCRYPTION_NOT_CONFIGURED,
    });
    serve({ failures: { '/api/profile': unavailable, '/api/living-phases': unavailable } });
    renderPage();

    expect(await screen.findByText('PROFILE_ENCRYPTION_KEY')).toBeInTheDocument();
    expect(screen.getByText('apps/api/.env')).toBeInTheDocument();
  });

  it('shows an error with a way to try again', async () => {
    const world = serve({ failures: { '/api/living-phases': new TypeError('Failed to fetch') } });
    renderPage();

    expect(await screen.findByText(/Could not reach the server/)).toBeInTheDocument();

    world.failures = {};
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Living phases' })).toBeInTheDocument();
  });
});

describe('ProfilePage comparing', () => {
  it('lays chosen homes out as columns, earliest first, listing only rows that differ by more than 5%', async () => {
    serve();
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });
    expect(screen.queryByText(/Pick two to four phases/)).not.toBeInTheDocument();

    fireEvent.click(within(cardFor('Madrid')).getByRole('button', { name: 'Compare' }));
    fireEvent.click(within(cardFor('Lisbon')).getByRole('button', { name: 'Compare' }));

    const table = await screen.findByRole('table', { name: /differ by more than 5%/ });
    expect(within(table).getAllByRole('columnheader')).toHaveLength(3);
    expect(within(table).getByRole('columnheader', { name: '🇵🇹 Lisbon 2020 – 2022' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: '🇪🇸 Madrid 2022 – now' })).toBeInTheDocument();
    expect(within(table).getByRole('row', { name: /Fixed costs €1,250 €1,500 \+€250/ })).toBeInTheDocument();
    expect(within(table).queryByRole('row', { name: /^Income/ })).not.toBeInTheDocument();
    expect(apiRequest.mock.calls.some(([path]) => path.startsWith('/api/living-phases/compare'))).toBe(false);
  });

  it('asks the server to convert homes in different currencies, and lays them out the same way', async () => {
    serve({ entries: [madridEntry, { ...lisbonEntry, currency: 'USD' }] });
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });

    fireEvent.click(within(cardFor('Madrid')).getByRole('button', { name: 'Compare' }));
    fireEvent.click(within(cardFor('Lisbon')).getByRole('button', { name: 'Compare' }));

    expect(await screen.findByRole('row', { name: /Fixed costs €1,000 €1,500 \+€500/ })).toBeInTheDocument();
    expect(apiRequest.mock.calls.some(([path]) => path === '/api/living-phases/compare?ids=p1%2Cp2')).toBe(true);
    expect(screen.getByText('Amounts shown in EUR, converted at the ECB rate.')).toBeInTheDocument();
  });

  it('adds a home from the comparison itself, and takes one out from its column', async () => {
    const porto = makeEntry({ phaseId: 'p3', name: 'Porto', city: 'Porto', countryCode: 'PT', status: 'past', startDate: '2017-01-01', endDate: '2019-12-31', monthlyFixedCostsMinor: 90000 });
    serve({ phases: [madrid, lisbon, makePhase({ id: 'p3', name: 'Porto', city: 'Porto', startDate: '2017-01-01', endDate: '2019-12-31', fixedCosts: [] })], entries: [madridEntry, lisbonEntry, porto] });
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });
    fireEvent.click(within(cardFor('Madrid')).getByRole('button', { name: 'Compare' }));
    fireEvent.click(within(cardFor('Lisbon')).getByRole('button', { name: 'Compare' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Add Porto to the comparison' }));

    expect(screen.getByRole('heading', { level: 2, name: 'Comparing 3 homes' })).toBeInTheDocument();
    expect(within(cardFor('Porto')).getByRole('button', { name: 'Compare' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Remove Lisbon from the comparison' }));

    expect(screen.getByRole('heading', { level: 2, name: 'Comparing 2 homes' })).toBeInTheDocument();
    expect(within(cardFor('Lisbon')).getByRole('button', { name: 'Compare' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('closes the comparison and clears the choice', async () => {
    serve();
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });
    fireEvent.click(within(cardFor('Madrid')).getByRole('button', { name: 'Compare' }));
    fireEvent.click(within(cardFor('Lisbon')).getByRole('button', { name: 'Compare' }));
    await screen.findByRole('button', { name: 'Close comparison' });

    fireEvent.click(screen.getByRole('button', { name: 'Close comparison' }));

    expect(screen.queryByRole('button', { name: 'Close comparison' })).not.toBeInTheDocument();
    expect(within(cardFor('Madrid')).getByRole('button', { name: 'Compare' })).toHaveAttribute('aria-pressed', 'false');
  });

  const porto = makeEntry({ phaseId: 'p3', name: 'Porto', city: 'Porto', countryCode: 'PT', status: 'past', startDate: '2017-01-01', endDate: '2019-12-31' });
  const threeHomes = () =>
    serve({
      phases: [madrid, lisbon, makePhase({ id: 'p3', name: 'Porto', city: 'Porto', startDate: '2017-01-01', endDate: '2019-12-31', fixedCosts: [] })],
      entries: [madridEntry, lisbonEntry, porto],
    });
  const pick = (name: string) => fireEvent.click(within(cardFor(name)).getByRole('button', { name: 'Compare' }));
  const comparisonTitle = (homes: number) => screen.getByRole('heading', { level: 2, name: `Comparing ${homes} homes` });
  const watchScrolling = () => vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => undefined);

  it('goes to the comparison on the tap that opens it, and for no tap after that', async () => {
    const shown = watchScrolling();
    threeHomes();
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });

    pick('Madrid');
    expect(shown).not.toHaveBeenCalled();

    pick('Lisbon');
    expect(comparisonTitle(2)).toHaveFocus();
    expect(shown.mock.contexts).toEqual([comparisonTitle(2)]);
    expect(shown).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' });

    pick('Porto'); // a third
    pick('Porto'); // and back to two
    expect(shown).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Close comparison' }));
    pick('Madrid');
    pick('Lisbon');
    expect(shown).toHaveBeenCalledTimes(2);
    shown.mockRestore();
  });

  it('waits for the figures in one currency before going there, and glides as they arrive', async () => {
    // They make the comparison much taller: a page travelling while that happens jumps.
    const shown = watchScrolling();
    const glide = vi.fn();
    serve({ entries: [madridEntry, { ...lisbonEntry, currency: 'USD' }] });
    render(
      <GlideContext.Provider value={{ glide, gliding: false, asked: 0 }}>
        <ProfilePage onBack={vi.fn()} onSignedOut={vi.fn()} />
      </GlideContext.Provider>
    );
    await screen.findByRole('heading', { name: 'Living phases' });

    pick('Madrid');
    pick('Lisbon');
    expect(shown).not.toHaveBeenCalled();
    expect(glide).toHaveBeenCalledTimes(1); // the opening

    await screen.findByRole('table');
    expect(comparisonTitle(2)).toHaveFocus();
    expect(shown).toHaveBeenCalledTimes(1);
    expect(glide).toHaveBeenCalledTimes(2); // the figures
    shown.mockRestore();
  });

  it('goes there without the travel when less motion is asked for', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === REDUCED_MOTION_QUERY, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
    const shown = watchScrolling();
    serve();
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });

    pick('Madrid');
    pick('Lisbon');

    expect(shown).toHaveBeenCalledWith({ block: 'start', behavior: 'instant' });
    shown.mockRestore();
    vi.unstubAllGlobals();
  });

  it('stays put when the tab is left and come back to', async () => {
    const shown = watchScrolling();
    serve();
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });
    pick('Madrid');
    pick('Lisbon');

    fireEvent.click(screen.getByRole('tab', { name: 'Goals' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Money in and out' }));

    expect(comparisonTitle(2)).not.toHaveFocus();
    expect(shown).toHaveBeenCalledTimes(1);
    shown.mockRestore();
  });

  it('glides what is below only as the comparison opens or closes', async () => {
    const glide = vi.fn();
    threeHomes();
    render(
      <GlideContext.Provider value={{ glide, gliding: false, asked: 0 }}>
        <ProfilePage onBack={vi.fn()} onSignedOut={vi.fn()} />
      </GlideContext.Provider>
    );
    await screen.findByRole('heading', { name: 'Living phases' });

    pick('Madrid');
    expect(glide).not.toHaveBeenCalled();
    pick('Lisbon');
    expect(glide).toHaveBeenCalledTimes(1);
    pick('Porto');
    expect(glide).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Close comparison' }));
    expect(glide).toHaveBeenCalledTimes(2);

    pick('Madrid');
    pick('Lisbon');
    pick('Lisbon'); // closed from a card
    expect(glide).toHaveBeenCalledTimes(4);
  });

  it('glides nothing, and leaves no fading copy, when the comparison’s place is above the screen', async () => {
    // Far down the page the browser keeps the tapped card still by moving the scroll: a glide on top would throw it off.
    const above = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, -900, 300, 40));
    const shown = watchScrolling();
    const glide = vi.fn();
    serve();
    const view = render(
      <GlideContext.Provider value={{ glide, gliding: false, asked: 0 }}>
        <ProfilePage onBack={vi.fn()} onSignedOut={vi.fn()} />
      </GlideContext.Provider>
    );
    await screen.findByRole('heading', { name: 'Living phases' });

    pick('Madrid');
    pick('Lisbon');
    expect(comparisonTitle(2)).toHaveFocus(); // still followed there
    pick('Lisbon');

    expect(glide).not.toHaveBeenCalled();
    expect(view.container.querySelector('.phase-comparison')).toBeNull();
    above.mockRestore();
    shown.mockRestore();
  });

  it('lets a deleted home leave the comparison as it would from its card', async () => {
    // Before the reload takes it: far down the page, that would draw a fading copy of the comparison over the screen.
    const glide = vi.fn();
    serve();
    render(
      <GlideContext.Provider value={{ glide, gliding: false, asked: 0 }}>
        <ProfilePage onBack={vi.fn()} onSignedOut={vi.fn()} />
      </GlideContext.Provider>
    );
    await screen.findByRole('heading', { name: 'Living phases' });
    pick('Madrid');
    pick('Lisbon');

    fireEvent.click(within(cardFor('Lisbon')).getByRole('button', { name: /Lisbon/ }));
    fireEvent.click(within(cardFor('Lisbon')).getByRole('button', { name: /Delete phase/ }));
    fireEvent.click(within(cardFor('Lisbon')).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(glide).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('button', { name: 'Close comparison' })).not.toBeInTheDocument();
  });

  it('keeps the four most recent choices', async () => {
    const extra = (id: string, name: string) => ({
      phase: makePhase({ id, name, city: name, countryCode: 'PT', startDate: '2017-01-01', endDate: '2019-12-31', fixedCosts: [] }),
      entry: makeEntry({ phaseId: id, name, city: name, countryCode: 'PT', status: 'past', startDate: '2017-01-01', endDate: '2019-12-31' }),
    });
    const [porto, faro] = [extra('p3', 'Porto'), extra('p4', 'Faro')];
    serve({ phases: [madrid, lisbon, porto.phase, faro.phase], entries: [madridEntry, lisbonEntry, porto.entry, faro.entry] });
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });

    for (const name of ['Madrid', 'Lisbon', 'Porto', 'Faro']) {
      fireEvent.click(within(cardFor(name)).getByRole('button', { name: 'Compare' }));
    }
    expect(within(await screen.findByRole('table')).getAllByRole('columnheader')).toHaveLength(4);
  });

  it('drops the oldest choice when a fifth home is picked', async () => {
    const more = ['Porto', 'Faro', 'Evora'].map((name, index) => ({
      phase: makePhase({ id: `x${index}`, name, city: name, startDate: '2017-01-01', endDate: '2019-12-31', fixedCosts: [] }),
      entry: makeEntry({ phaseId: `x${index}`, name, city: name, status: 'past', startDate: '2017-01-01', endDate: '2019-12-31' }),
    }));
    serve({ phases: [madrid, lisbon, ...more.map((m) => m.phase)], entries: [madridEntry, lisbonEntry, ...more.map((m) => m.entry)] });
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });

    for (const name of ['Madrid', 'Lisbon', 'Porto', 'Faro', 'Evora']) {
      fireEvent.click(within(cardFor(name)).getByRole('button', { name: 'Compare' }));
    }

    expect(within(cardFor('Madrid')).getByRole('button', { name: 'Compare' })).toHaveAttribute('aria-pressed', 'false');
    expect(within(cardFor('Evora')).getByRole('button', { name: 'Compare' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('refreshes an open comparison after a phase is changed, instead of leaving old numbers on screen', async () => {
    const world = serve({ entries: [madridEntry, { ...lisbonEntry, currency: 'USD' }] });
    const answer = apiRequest.getMockImplementation() as RequestFn;
    let madridCostsMinor = 150000;
    apiRequest.mockImplementation(async (path, schema, options) => {
      const response = await answer(path, schema, options);
      return path.startsWith('/api/living-phases/compare')
        ? { ...(response as object), homes: [figuresOf(lisbonEntry, 100000), figuresOf(madridEntry, madridCostsMinor)] }
        : response;
    });
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });
    fireEvent.click(within(cardFor('Madrid')).getByRole('button', { name: 'Compare' }));
    fireEvent.click(within(cardFor('Lisbon')).getByRole('button', { name: 'Compare' }));
    await screen.findByRole('row', { name: /Fixed costs €1,000 €1,500/ });

    madridCostsMinor = 180000; // what the server now says, after the person edits Lisbon
    world.entries = [madridEntry, { ...lisbonEntry, currency: 'USD', monthlyFixedCostsMinor: 110000 }];
    fireEvent.click(within(cardFor('Lisbon')).getByRole('button', { name: /Lisbon/ }));
    fireEvent.click(within(cardFor('Lisbon')).getByRole('button', { name: /Edit phase/ }));
    clickContinue();
    clickContinue();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('row', { name: /Fixed costs €1,000 €1,800/ })).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /Fixed costs €1,000 €1,500/ })).not.toBeInTheDocument();
  });
});

describe('ProfilePage changes', () => {
  async function addPortoPhase() {
    fireEvent.click(screen.getByRole('button', { name: /Add living phase/ }));
    await chooseCountry('Country', 'portu', /Portugal/);
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Porto' } });
    clickContinue();
    fireEvent.change(screen.getByLabelText('Moved in'), { target: { value: '2017-01-01' } });
    fireEvent.change(screen.getByLabelText('Moved out'), { target: { value: '2019-12-31' } });
    clickContinue();
    fireEvent.change(screen.getByLabelText('Monthly net income (optional)'), { target: { value: '2100' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Add living phase' }));
  }

  it('adds a phase, closes the dialog and opens the new card for its bills', async () => {
    const world = serve();
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });
    world.phases = [...world.phases, makePhase({ id: 'new-phase', name: 'Porto flat', city: 'Porto', countryCode: 'PT', startDate: '2017-01-01', endDate: '2019-12-31', fixedCosts: [] })];
    world.entries = [...world.entries, makeEntry({ phaseId: 'new-phase', name: 'Porto flat', city: 'Porto', countryCode: 'PT', status: 'past', startDate: '2017-01-01', endDate: '2019-12-31' })];

    await addPortoPhase();

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const post = apiRequest.mock.calls.find(([, , options]) => options?.method === 'POST');
    expect(post?.[0]).toBe('/api/living-phases');
    expect(post?.[2]?.body).toMatchObject({ name: '🇵🇹 Porto', city: 'Porto', countryCode: 'PT', endDate: '2019-12-31', incomeStreams: [{ label: 'Salary', amountMinor: 210000, startDate: '2017-01-01', endDate: null }] });
    const card = await waitFor(() => cardFor('Porto'));
    expect(within(card).getByRole('button', { name: /Porto/ })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Living phase added')).toBeInTheDocument();
  });

  it('keeps the dialog open on the dates and names the clash when they overlap', async () => {
    serve({
      failures: {
        'POST /api/living-phases': new ApiError(409, 'Phases overlap', { error: 'Phases overlap', conflictingPhaseIds: ['p2'] }),
      },
    });
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });

    await addPortoPhase();

    expect(await screen.findByText(/These dates overlap 🇵🇹 Lisbon \(Jan 2020 – Aug 2022\)/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'When were you there?' })).toBeInTheDocument();
  });

  it('edits a phase through the dialog', async () => {
    serve();
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });
    fireEvent.click(within(cardFor('Lisbon')).getByRole('button', { name: /Lisbon/ }));

    fireEvent.click(within(cardFor('Lisbon')).getByRole('button', { name: /Edit phase/ }));
    expect(screen.getByRole('dialog', { name: 'Edit living phase' })).toBeInTheDocument();
    clickContinue();
    clickContinue();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(apiCommand).toHaveBeenCalledWith('/api/living-phases/p2', {
        method: 'PATCH',
        body: expect.objectContaining({ name: '🇵🇹 Lisbon' }),
      })
    );
    // Changing a home leaves its income list alone.
    expect(apiCommand.mock.calls.find(([path]) => path === '/api/living-phases/p2')?.[1]?.body).not.toHaveProperty('incomeStreams');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('deletes a phase after confirming', async () => {
    serve();
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });
    fireEvent.click(within(cardFor('Lisbon')).getByRole('button', { name: /Lisbon/ }));

    fireEvent.click(within(cardFor('Lisbon')).getByRole('button', { name: /Delete phase/ }));
    fireEvent.click(within(cardFor('Lisbon')).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(apiCommand).toHaveBeenCalledWith('/api/living-phases/p2', { method: 'DELETE' }));
  });

  it('saves the profile', async () => {
    serve();
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });

    fireEvent.click(screen.getByRole('button', { name: 'Demographics & Household Settings' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Juan P. Doyle' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(apiCommand).toHaveBeenCalledWith('/api/profile', { method: 'PUT', body: { ...makeProfile(), fullName: 'Juan P. Doyle' } })
    );
    expect(await screen.findByText('Juan P. Doyle')).toBeInTheDocument();
  });
});

const timelineLoads = () => apiRequest.mock.calls.filter(([path]) => path === '/api/living-phases/timeline').length;
const billLoads = () =>
  apiRequest.mock.calls.filter(([path, , options]) => path === '/api/billing-records' && !options?.method).length;

describe('ProfilePage bills', () => {
  it('shows each phase its own bills in the ledger, with no banner comparing them to what was declared', async () => {
    serve({
      records: [makeBill({ id: 'mine', phaseId: 'p1', vendor: 'Iberdrola' }), makeBill({ id: 'other', phaseId: 'p2', vendor: 'EDP' })],
    });
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });
    await waitFor(() => expect(billLoads()).toBe(1));
    fireEvent.click(within(cardFor('Madrid')).getByRole('button', { name: /Madrid/ }));

    fireEvent.click(within(cardFor('Madrid')).getByRole('button', { name: /Bills & costs/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Electricity/ }));

    const bills = await screen.findByRole('list', { name: 'Bills of Electricity' });
    expect(within(bills).getByText(/Iberdrola/)).toBeInTheDocument();
    expect(within(bills).queryByText(/EDP/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Bills say about/)).not.toBeInTheDocument();
  });

  it('logs a bill and reloads the timeline and the bills, so the numbers are never stale', async () => {
    serve();
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });
    await waitFor(() => expect(billLoads()).toBe(1));
    fireEvent.click(screen.getByRole('button', { name: /Add expense/ }));

    const dialog = within(screen.getByRole('dialog', { name: 'Add an expense' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Enter it manually' }));
    // The wizard is a new dialog after the first step: ask for it again.
    const wizard = within(screen.getByRole('dialog', { name: 'Add an expense' }));
    fireEvent.change(wizard.getByLabelText('Who do you pay?'), { target: { value: 'Iberdrola' } });
    fireEvent.click(wizard.getByRole('radio', { name: 'Electricity' }));
    fireEvent.click(wizard.getByRole('button', { name: 'Continue' }));
    fireEvent.change(wizard.getByLabelText('Total on the bill'), { target: { value: '96' } });
    fireEvent.click(wizard.getByRole('radio', { name: 'Every 2 months' }));
    fireEvent.click(wizard.getByRole('button', { name: 'Continue' }));
    fireEvent.click(wizard.getByRole('button', { name: 'Add expense' }));

    await waitFor(() =>
      expect(apiRequest).toHaveBeenCalledWith(
        '/api/billing-records',
        expect.anything(),
        expect.objectContaining({
          method: 'POST',
          body: expect.objectContaining({
            phaseId: 'p1',
            category: 'ELECTRICITY',
            cadence: 'BIMONTHLY',
            periodStart: '2026-09-01',
            periodEnd: '2026-10-31',
            amountMinor: 9600,
            vendor: 'Iberdrola',
          }),
        })
      )
    );
    await waitFor(() => expect(billLoads()).toBeGreaterThanOrEqual(2));
    // The monthly costs of the home come from its bills, so the timeline is read again too.
    await waitFor(() => expect(timelineLoads()).toBeGreaterThanOrEqual(2));
  });

  it('says what a new bill did to what is kept each month, once the timeline has been read again', async () => {
    const world = serve();
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });
    fireEvent.click(screen.getByRole('button', { name: /Add expense/ }));
    const dialog = within(screen.getByRole('dialog', { name: 'Add an expense' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Enter it manually' }));
    const wizard = within(screen.getByRole('dialog', { name: 'Add an expense' }));
    fireEvent.change(wizard.getByLabelText('Who do you pay?'), { target: { value: 'Iberdrola' } });
    fireEvent.click(wizard.getByRole('radio', { name: 'Electricity' }));
    fireEvent.click(wizard.getByRole('button', { name: 'Continue' }));
    fireEvent.change(wizard.getByLabelText('Total on the bill'), { target: { value: '96' } });
    fireEvent.click(wizard.getByRole('radio', { name: 'Every 2 months' }));
    fireEvent.click(wizard.getByRole('button', { name: 'Continue' }));
    // What the server will answer once the bill is in: the share kept goes down.
    world.entries = [{ ...madridEntry, savingsRate: 0.49 }, lisbonEntry];

    fireEvent.click(wizard.getByRole('button', { name: 'Add expense' }));

    expect(await screen.findByText('Electricity €48/month added. You now keep 49% (was 53%).')).toBeInTheDocument();
  });

  it('offers one Add expense for the whole page, and none on the cards', async () => {
    serve();
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });

    expect(screen.getAllByRole('button', { name: /Add expense/ })).toHaveLength(1);
    expect(within(cardFor('Madrid')).queryByRole('button', { name: /Add (an )?expense/ })).not.toBeInTheDocument();
  });

  it('hides Add expense until there is a home to put it in', async () => {
    serve({ phases: [], entries: [] });
    renderPage();
    await screen.findByRole('button', { name: 'Add your first living phase' });

    expect(screen.queryByRole('button', { name: /Add expense/ })).not.toBeInTheDocument();
  });

  it('files a bill in the home its dates fall in, not the one that was open', async () => {
    serve();
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });
    fireEvent.click(screen.getByRole('button', { name: /Add expense/ }));

    const dialog = within(screen.getByRole('dialog', { name: 'Add an expense' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Enter it manually' }));
    // The wizard is a new dialog after the first step: ask for it again.
    const wizard = within(screen.getByRole('dialog', { name: 'Add an expense' }));
    fireEvent.change(wizard.getByLabelText('Who do you pay?'), { target: { value: 'Iberdrola' } });
    fireEvent.click(wizard.getByRole('radio', { name: 'Electricity' }));
    fireEvent.click(wizard.getByRole('button', { name: 'Continue' }));
    fireEvent.change(wizard.getByLabelText('Total on the bill'), { target: { value: '70' } });
    fireEvent.click(wizard.getByRole('radio', { name: 'Every month' }));
    fireEvent.click(wizard.getByRole('button', { name: 'Continue' }));
    fireEvent.change(wizard.getByLabelText('Covers from'), { target: { value: '2021-03-01' } });
    fireEvent.change(wizard.getByLabelText('Until'), { target: { value: '2021-03-31' } });
    fireEvent.click(wizard.getByRole('button', { name: 'Add expense' }));

    await waitFor(() =>
      expect(apiRequest).toHaveBeenCalledWith('/api/billing-records', expect.anything(), expect.objectContaining({ method: 'POST', body: expect.objectContaining({ phaseId: 'p2', periodStart: '2021-03-01' }) }))
    );
    expect(await screen.findByText('Expense added to 🇵🇹 Lisbon')).toBeInTheDocument();
  });

  it('refreshes the timeline and bills after a living phase changes (a deleted phase takes its bills with it)', async () => {
    const world = serve();
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });
    await waitFor(() => expect(billLoads()).toBe(1));
    world.entries = [madridEntry, { ...lisbonEntry, monthlyFixedCostsMinor: 100000 }];

    fireEvent.click(within(cardFor('Lisbon')).getByRole('button', { name: /Lisbon/ }));
    fireEvent.click(within(cardFor('Lisbon')).getByRole('button', { name: /Delete phase/ }));
    fireEvent.click(within(cardFor('Lisbon')).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(billLoads()).toBe(2));
  });
});

describe('ProfilePage tabs', () => {
  const openMilestones = () => fireEvent.click(screen.getByRole('tab', { name: 'Goals' }));

  it('opens on living costs & career: the phases, with Add expense as the one solid button, and the demographics at the bottom', async () => {
    serve();
    renderPage();

    const phases = await screen.findByRole('heading', { name: 'Living phases' });
    expect(screen.getByRole('tab', { name: 'Money in and out' })).toHaveAttribute('aria-selected', 'true');
    // One footprint for both actions: the same base class, and only the first is solid.
    expect(screen.getByRole('button', { name: 'Add expense' })).toHaveClass('profile-action-button', 'profile-action-button--primary');
    expect(screen.getByRole('button', { name: 'Add living phase' })).toHaveClass('profile-action-button', 'profile-action-button--outline');
    expect(screen.getByRole('button', { name: 'Add living phase' })).not.toHaveClass('profile-action-button--primary');
    expect(screen.queryByRole('heading', { name: 'Second Salary' })).not.toBeInTheDocument();

    const demographics = screen.getByText('Juan Doyle');
    expect(phases.compareDocumentPosition(demographics) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('puts the second salary, the capital horizon and where you stand on the other tab', async () => {
    serve();
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });

    openMilestones();

    expect(await screen.findByRole('heading', { name: 'Second Salary' })).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Capital horizon' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Where you stand' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Living phases' })).not.toBeInTheDocument();
  });

  it('remembers the open tab for the rest of the session', async () => {
    serve();
    const first = render(<ProfilePage onBack={vi.fn()} onSignedOut={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Living phases' });
    openMilestones();
    first.unmount();

    render(<ProfilePage onBack={vi.fn()} onSignedOut={vi.fn()} />);
    expect(await screen.findByRole('heading', { name: 'Second Salary' })).toBeInTheDocument();
  });

  it('sets the second salary target through the profile', async () => {
    serve();
    renderPage();
    await screen.findByRole('heading', { name: 'Living phases' });
    openMilestones();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit target' }));
    fireEvent.change(screen.getByLabelText('Monthly target (EUR)'), { target: { value: '4000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save target' }));

    await waitFor(() => expect(apiCommand).toHaveBeenCalledWith('/api/profile/second-salary-target', { method: 'PUT', body: { monthlyMinor: 400_000 } }));
  });

  it('shows no tabs before the first home and profile exist', async () => {
    serve({ profile: makeProfile({ fullName: null, birthYear: null, nationalities: [], taxResidence: null, employmentStatus: null }), phases: [], entries: [] });
    renderPage();

    await screen.findByRole('button', { name: 'Tell us about yourself' });

    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Second Salary' })).not.toBeInTheDocument();
  });
});

describe('ProfilePage first time', () => {
  const emptyProfile = makeProfile({ fullName: null, birthYear: null, nationalities: [], taxResidence: null, employmentStatus: null });

  it('offers one button, and no competing ways to add a home', async () => {
    serve({ profile: emptyProfile, phases: [], entries: [] });
    renderPage();

    expect(await screen.findByRole('button', { name: 'Tell us about yourself' })).toBeInTheDocument();

    expect(screen.queryByRole('button', { name: /Add living phase/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add your first living phase' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add details' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button').filter((button) => button.className.includes('btn-primary-apply'))).toHaveLength(1);
  });

  it('asks three questions, then saves the home and the name the account already has', async () => {
    serve({ profile: emptyProfile, phases: [], entries: [] });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Tell us about yourself' }));
    expect(screen.getByRole('dialog', { name: 'Tell us about yourself' })).toBeInTheDocument();

    await chooseCountry('Country', 'arg', /Argentina/);
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Buenos Aires' } });
    clickContinue();
    fireEvent.change(screen.getByLabelText('Monthly income after tax (optional)'), { target: { value: '1500' } });
    clickContinue();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Finish' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(apiCommand).toHaveBeenCalledWith('/api/profile', { method: 'PUT', body: expect.objectContaining({ fullName: 'Joe Doyle' }) });
    const post = apiRequest.mock.calls.find(([, , options]) => options?.method === 'POST');
    expect(post?.[0]).toBe('/api/living-phases');
    expect(post?.[2]?.body).toMatchObject({ name: '🇦🇷 Buenos Aires', countryCode: 'AR', currency: 'ARS', startDate: '2026-10-31', endDate: null });
    expect(screen.getByText('Profile saved')).toBeInTheDocument();
  });

  it('offers what to do next once the first home is saved: log the first transaction', async () => {
    serve({ profile: emptyProfile, phases: [], entries: [] });
    const onHomeSaved = vi.fn();
    const { onLogTransaction } = renderPage(false, { onHomeSaved });
    fireEvent.click(await screen.findByRole('button', { name: 'Tell us about yourself' }));
    await chooseCountry('Country', 'arg', /Argentina/);
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Buenos Aires' } });
    clickContinue();
    clickContinue();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Finish' }));

    const next = await screen.findByRole('region', { name: 'Your home is saved' });

    expect(within(next).getByText(/Log your first transaction/)).toBeInTheDocument();
    // Home hears of it too, so its first steps do not ask for the home again.
    expect(onHomeSaved).toHaveBeenCalledTimes(1);
    fireEvent.click(within(next).getByRole('button', { name: 'Log Transaction' }));
    expect(onLogTransaction).toHaveBeenCalledTimes(1);
  });

  it('leaves the first-time flow in the profile card afterwards: the rest is asked later, from the demographics', async () => {
    serve({ profile: emptyProfile, phases: [madrid], entries: [madridEntry] });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Demographics & Household Settings' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tell us about yourself' })).not.toBeInTheDocument();
  });

  it('brings the dialog back, on the same step, after a refresh while it was open', async () => {
    serve({ profile: emptyProfile, phases: [], entries: [] });
    const first = render(<ProfilePage onBack={vi.fn()} onSignedOut={vi.fn()} accountName="Joe" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Tell us about yourself' }));
    await chooseCountry('Country', 'arg', /Argentina/);
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Buenos Aires' } });
    clickContinue();
    first.unmount();

    render(<ProfilePage onBack={vi.fn()} onSignedOut={vi.fn()} accountName="Joe" />);

    expect(await screen.findByRole('dialog', { name: 'Tell us about yourself' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'What do you earn each month, after tax?' })).toBeInTheDocument();
  });

  it('does not open the dialog by itself on a later visit, after it was closed on purpose', async () => {
    serve({ profile: emptyProfile, phases: [], entries: [] });
    const first = render(<ProfilePage onBack={vi.fn()} onSignedOut={vi.fn()} accountName="Joe" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Tell us about yourself' }));
    await chooseCountry('Country', 'arg', /Argentina/);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    first.unmount();

    render(<ProfilePage onBack={vi.fn()} onSignedOut={vi.fn()} accountName="Joe" />);

    expect(await screen.findByRole('button', { name: 'Tell us about yourself' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps a single call to action once the profile is filled in but there is no home yet', async () => {
    serve({ phases: [], entries: [] });
    renderPage();

    expect(await screen.findByRole('button', { name: 'Add your first living phase' })).toBeInTheDocument();

    expect(screen.queryByRole('button', { name: /^Add living phase/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tell us about yourself' })).not.toBeInTheDocument();
  });
});

describe('ProfilePage analytics tab (admin only)', () => {
  const analyticsRequests = () => apiRequest.mock.calls.filter(([path]) => path === '/api/admin/analytics');

  it('is not there for anyone else, and nothing is asked for it', async () => {
    serve();
    renderPage();

    await screen.findByRole('heading', { name: 'Living phases' });
    expect(screen.queryByRole('tab', { name: 'Analytics' })).not.toBeInTheDocument();
    expect(analyticsRequests()).toHaveLength(0);
  });

  it('is a third tab for the admin, and asks for nothing until it is opened', async () => {
    serve();
    renderPage(true);

    expect(await screen.findByRole('tab', { name: 'Analytics' })).toBeInTheDocument();
    expect(analyticsRequests()).toHaveLength(0);
  });

  it('shows how many customers there are when it is opened', async () => {
    serve();
    renderPage(true);

    fireEvent.click(await screen.findByRole('tab', { name: 'Analytics' }));

    expect(await screen.findByRole('img', { name: '48' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '30' })).toBeInTheDocument();
    expect(screen.getByText('62.5% of customers')).toBeInTheDocument();
    expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'profile-panel-analytics');
    expect(analyticsRequests()).toHaveLength(1);
  });

  it('opens on a remembered Analytics tab for the admin', async () => {
    sessionStorage.setItem('profile-tab', 'analytics');
    serve();
    renderPage(true);

    expect(await screen.findByRole('img', { name: '48' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Analytics' })).toHaveAttribute('aria-selected', 'true');
  });

  it('falls back to the first tab for anyone else who had it remembered, with nothing asked', async () => {
    sessionStorage.setItem('profile-tab', 'analytics');
    serve();
    renderPage(false);

    expect(await screen.findByRole('heading', { name: 'Living phases' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Money in and out' })).toHaveAttribute('aria-selected', 'true');
    expect(analyticsRequests()).toHaveLength(0);
  });

  describe('an administrator who has nothing yet', () => {
    const emptyProfile = makeProfile({ fullName: null, birthYear: null, nationalities: [], taxResidence: null, employmentStatus: null });
    const emptyWorld = () => serve({ profile: emptyProfile, phases: [], entries: [] });

    it('still gets a real tab strip, with Analytics as a tab beside the first-time button, never a loose section', async () => {
      emptyWorld();
      renderPage(true);

      expect(await screen.findByRole('tablist', { name: 'Profile sections' })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Money in and out' })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('tab', { name: 'Analytics' })).toBeInTheDocument();
      // The regular tab keeps its own empty state: the single first-time button.
      expect(screen.getByRole('button', { name: 'Tell us about yourself' })).toBeInTheDocument();
      // No section of its own on the page: the figures only exist inside the tab.
      expect(screen.queryByRole('heading', { name: 'Analytics' })).not.toBeInTheDocument();
      expect(screen.queryByRole('img', { name: '48' })).not.toBeInTheDocument();
      expect(analyticsRequests()).toHaveLength(0);
    });

    it('opens the Analytics tab and shows the customers there', async () => {
      emptyWorld();
      renderPage(true);

      fireEvent.click(await screen.findByRole('tab', { name: 'Analytics' }));

      expect(await screen.findByRole('img', { name: '48' })).toBeInTheDocument();
      expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'profile-panel-analytics');
      expect(screen.getByText('Admin area: only administrators see this.')).toBeInTheDocument();
      expect(analyticsRequests()).toHaveLength(1);
    });

    it('opens on a remembered Analytics tab', async () => {
      sessionStorage.setItem('profile-tab', 'analytics');
      emptyWorld();
      renderPage(true);

      expect(await screen.findByRole('img', { name: '48' })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Analytics' })).toHaveAttribute('aria-selected', 'true');
    });

    it('shows nobody else a tab, the figures, or a request for them: the single first-time button as before', async () => {
      emptyWorld();
      renderPage(false);

      await screen.findByRole('button', { name: 'Tell us about yourself' });
      expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: 'Analytics' })).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Analytics' })).not.toBeInTheDocument();
      expect(analyticsRequests()).toHaveLength(0);
    });

    it('falls back for anyone else who had Analytics remembered, with nothing asked', async () => {
      sessionStorage.setItem('profile-tab', 'analytics');
      emptyWorld();
      renderPage(false);

      await screen.findByRole('button', { name: 'Tell us about yourself' });
      expect(screen.queryByRole('tab')).not.toBeInTheDocument();
      expect(analyticsRequests()).toHaveLength(0);
    });
  });
});
