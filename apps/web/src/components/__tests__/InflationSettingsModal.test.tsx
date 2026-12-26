import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import * as http from '../../lib/authorizedFetch';
import InflationSettingsModal from '../InflationSettingsModal';

vi.mock('../../lib/authorizedFetch', () => ({ authorizedFetch: vi.fn(), readAuthToken: vi.fn() }));

const authorizedFetch = http.authorizedFetch as unknown as Mock<(path: string, init?: RequestInit) => Promise<Response>>;
const answer = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));

const PUBLISHED = [
  { country: 'Spain', percent: 4, month: '2026-11' },
  { country: 'Argentina', percent: 31.9, month: '2026-11' },
];
const SPAIN = { percent: 4, month: '2026-11' };

const onUpdate = vi.fn();
const onClose = vi.fn();

function open(props: Partial<Parameters<typeof InflationSettingsModal>[0]> = {}) {
  return render(<InflationSettingsModal currentCountry="Spain" currentRate={4} published={SPAIN} onClose={onClose} onUpdate={onUpdate} {...props} />);
}

const rate = () => screen.getByRole('spinbutton', { name: 'Annual Inflation Rate (%)' });
const country = () => screen.getByRole('combobox', { name: 'Resident Country' });
// Submitted directly: the test browser refuses 4 for a step of 0.1 (a floating-point remainder), which real ones allow.
const save = () => fireEvent.submit(screen.getByRole('button', { name: 'Save Settings' }).closest('form')!);
const written = () => authorizedFetch.mock.calls.filter(([path]) => path === '/api/user/config').map(([, init]) => JSON.parse(String(init?.body)));

beforeEach(() => {
  authorizedFetch.mockReset();
  authorizedFetch.mockImplementation((path) => (path === '/api/user/inflation' ? answer({ countries: PUBLISHED }) : answer({})));
  onUpdate.mockReset();
  onClose.mockReset();
});

describe('the inflation settings', () => {
  it('shows the published figure with its month and source, and follows it', async () => {
    open();

    expect(screen.getByText('4% in the 12 months to Nov 2026 · OECD')).toBeInTheDocument();
    expect(rate()).toHaveValue(4);
    expect(screen.getByText('Follows the published figure.')).toBeInTheDocument();
    expect(await screen.findByRole('option', { name: 'Argentina (31.9% / year)' })).toBeInTheDocument();

    save();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(written()).toEqual([{ country: 'Spain', annualInflationRate: null }]);
    expect(onUpdate).toHaveBeenCalledWith('Spain', 4);
  });

  it('keeps a rate the person types, saying what is published beside it', async () => {
    open();

    fireEvent.change(rate(), { target: { value: '6.5' } });
    expect(screen.getByText('Your rate. Published: 4%.')).toBeInTheDocument();
    save();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(written()).toEqual([{ country: 'Spain', annualInflationRate: 6.5 }]);
    expect(onUpdate).toHaveBeenCalledWith('Spain', 6.5);
  });

  it('goes back to the published figure in one press', async () => {
    open({ currentRate: 6.5, rateTyped: true });
    expect(rate()).toHaveValue(6.5);

    fireEvent.click(screen.getByRole('button', { name: 'Use published' }));

    expect(rate()).toHaveValue(4);
    save();
    await waitFor(() => expect(written()).toEqual([{ country: 'Spain', annualInflationRate: null }]));
  });

  it('brings a typed rate back after looking at another country', async () => {
    open({ currentRate: 6.5, rateTyped: true });
    await screen.findByRole('option', { name: 'Argentina (31.9% / year)' });

    fireEvent.change(country(), { target: { value: 'Argentina' } });
    expect(rate()).toHaveValue(31.9);
    fireEvent.change(country(), { target: { value: 'Spain' } });

    expect(rate()).toHaveValue(6.5);
  });

  it('keeps the published figure chosen after looking at another country', async () => {
    open({ currentRate: 6.5, rateTyped: true });
    await screen.findByRole('option', { name: 'Argentina (31.9% / year)' });

    fireEvent.click(screen.getByRole('button', { name: 'Use published' }));
    fireEvent.change(country(), { target: { value: 'Argentina' } });
    fireEvent.change(country(), { target: { value: 'Spain' } });

    expect(rate()).toHaveValue(4);
  });

  it('asks for the rate somewhere whose prices are not followed', async () => {
    open();

    fireEvent.change(country(), { target: { value: 'Custom' } });

    expect(rate()).toBeRequired();
    expect(rate()).toHaveValue(null);
    expect(screen.queryByRole('button', { name: /Sync Latest/ })).not.toBeInTheDocument();
    expect(screen.getByText('Nothing to follow here. Type your rate.')).toBeInTheDocument();
  });

  it('says so when nothing is published yet, and can still be saved', async () => {
    authorizedFetch.mockImplementation((path) => (path === '/api/user/inflation' ? answer({ countries: [] }) : answer({})));
    open({ currentRate: undefined, published: null });

    expect(await screen.findByText('No published figure yet.')).toBeInTheDocument();
    expect(rate()).toHaveValue(null);
    save();

    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith('Spain', undefined));
    expect(written()).toEqual([{ country: 'Spain', annualInflationRate: null }]);
  });

  it('reads the latest figure of the country shown when asked', async () => {
    authorizedFetch.mockImplementation((path) =>
      path === '/api/user/sync-inflation' ? answer({ publishedInflation: { percent: 3.8, month: '2026-12' } }) : answer({ countries: PUBLISHED })
    );
    open();

    fireEvent.click(screen.getByRole('button', { name: /Sync Latest/ }));

    expect(await screen.findByText('3.8% in the 12 months to Dec 2026 · OECD')).toBeInTheDocument();
    expect(rate()).toHaveValue(3.8);
    const [, init] = authorizedFetch.mock.calls.find(([path]) => path === '/api/user/sync-inflation')!;
    expect(JSON.parse(String(init?.body))).toEqual({ country: 'Spain' });
  });
});
