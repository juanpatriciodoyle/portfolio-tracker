import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import TransactionForm from '../TransactionForm';

// The market search goes to `fetch`, which `search` below answers, so the calls counted here are the saves alone.
const api = vi.hoisted(() => vi.fn());
vi.mock('../../lib/authorizedFetch', () => ({
  authorizedFetch: (path: string, init?: RequestInit) => (path.startsWith('/api/market/') ? fetch(path) : api(path, init)),
  readAuthToken: vi.fn(),
}));

const authorizedFetch = api as unknown as Mock<(path: string, init?: RequestInit) => Promise<Response>>;
const answer = (body: unknown, ok = true, status = 201) => Promise.resolve({ ok, status, json: async () => body } as Response);
const sent = () => JSON.parse(String(authorizedFetch.mock.calls[0][1]?.body)) as Record<string, unknown>;

const search = (items: unknown[]) => {
  globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => items });
};
const pick = async (symbol: string) => {
  fireEvent.change(screen.getByLabelText(/Stock, fund or crypto/), { target: { value: symbol.slice(0, 3) } });
  fireEvent.click(await screen.findByText(symbol));
};
const details = () => screen.getByRole('button', { name: /Details/ });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save transaction' }));

beforeEach(() => {
  authorizedFetch.mockReset();
  authorizedFetch.mockImplementation(() => answer({ success: true }));
});

describe('TransactionForm: the short form for a first investment', () => {
  it('asks only for the instrument, the quantity, what was paid in euros and the day, with the cursor in the first', () => {
    render(<TransactionForm first="BOUGHT" />);

    expect(screen.getByLabelText(/Stock, fund or crypto/)).toHaveFocus();
    expect(screen.getByLabelText('Quantity')).toBeInTheDocument();
    expect(screen.getByLabelText('Total paid, in euros')).toBeInTheDocument();
    expect(screen.getByLabelText(/Transaction date/)).toBeInTheDocument();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    for (const gone of ['Buy', 'Sell', 'Deposit', 'Withdraw']) expect(screen.queryByRole('button', { name: gone })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Asset Class')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Region / Geography')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Broker fee')).not.toBeInTheDocument();
    expect(details()).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows what it will record beside Details, and sends the same request the full form would', async () => {
    const onSuccess = vi.fn();
    search([{ symbol: 'AAPL', name: 'Apple Inc.', assetClass: 'Stock', sector: 'Technology' }]);
    render(<TransactionForm first="BOUGHT" onSuccess={onSuccess} />);

    await pick('AAPL');
    expect(details()).toHaveAttribute('aria-expanded', 'false');
    expect(details()).toHaveTextContent('Stock · Technology · North America');

    fireEvent.change(screen.getByLabelText('Total paid, in euros'), { target: { value: '1500' } });
    save();

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith({ type: 'BOUGHT', name: 'Apple Inc.' }));
    expect(sent()).toMatchObject({ type: 'BOUGHT', symbol: 'AAPL', amount: 1500, quantity: 1, fee: 0, assetClass: 'Stock', sector: 'Technology', region: 'North America', currency: 'EUR', paidWithCash: false });
  });

  it('opens Details by itself when the pick does not say the region, and keeps them open once one is chosen', async () => {
    search([{ symbol: 'VWCE.DE', name: 'Vanguard FTSE All-World', assetClass: 'ETF', sector: 'General Market' }]);
    render(<TransactionForm first="BOUGHT" />);

    await pick('VWCE.DE');
    expect(details()).toHaveAttribute('aria-expanded', 'true');

    fireEvent.change(screen.getByLabelText('Region / Geography'), { target: { value: 'Global' } });
    expect(details()).toHaveAttribute('aria-expanded', 'true');
  });

  it('opens Details by itself, and says why, once the region of a typed symbol is all that is missing', () => {
    render(<TransactionForm first="BOUGHT" />);
    fireEvent.change(screen.getByLabelText(/Stock, fund or crypto/), { target: { value: 'ABC.XX' } });
    expect(details()).toHaveAttribute('aria-expanded', 'false');

    fireEvent.change(screen.getByLabelText('Total paid, in euros'), { target: { value: '10' } });
    expect(details()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('To save, choose the region this is in.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save transaction' })).toHaveAttribute('aria-disabled', 'true');

    // It can be folded again, and it is not opened a second time.
    fireEvent.click(details());
    expect(details()).toHaveAttribute('aria-expanded', 'false');
  });

  it('does not claim euros for a person whose figures are in another currency', () => {
    render(<TransactionForm first="BOUGHT" currency="GBP" />);
    expect(screen.queryByLabelText(/in euros/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Total amount paid')).toBeInTheDocument();
  });
});

describe('TransactionForm: the short form for a first amount of cash', () => {
  it('asks for the amount in euros and the day, with the fee folded away, and records a deposit', async () => {
    const onSuccess = vi.fn();
    render(<TransactionForm first="DEPOSIT" onSuccess={onSuccess} />);

    expect(screen.getByLabelText('Amount, in euros')).toHaveFocus();
    expect(screen.queryByLabelText(/Stock, fund or crypto/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save transaction' })).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(details());
    expect(screen.getByLabelText('Broker fee')).toBeInTheDocument();
    expect(screen.queryByLabelText('Region / Geography')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Amount, in euros'), { target: { value: '500' } });
    save();

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith({ type: 'DEPOSIT', name: null }));
    expect(sent()).toMatchObject({ type: 'DEPOSIT', symbol: 'CASH', amount: 500, assetClass: 'Cash', region: 'Global', currency: 'EUR' });
  });
});
