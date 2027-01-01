import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openDetails } from '../../test/formHelpers';
import TransactionForm from '../TransactionForm';

// The market search is answered by `search` below, so the calls counted here are the saves alone.
const server = vi.fn<(path: string, init?: RequestInit) => Promise<Response>>();
let found: unknown[] = [];
const route = (path: string, init?: RequestInit) =>
  path.startsWith('/api/market/') ? Promise.resolve({ ok: true, json: async () => found } as Response) : server(path, init);
const answer = (body: unknown, ok = true) => Promise.resolve({ ok, json: async () => body } as Response);
const posted = () => JSON.parse(String(server.mock.calls[0][1]?.body));

const search = (results: unknown[]) => {
  found = results;
  vi.stubGlobal('fetch', route);
};

beforeEach(() => {
  vi.restoreAllMocks();
  server.mockReset();
  search([]);
});

describe('TransactionForm: plain labels, tied to their fields', () => {
  it('says what each amount is without a currency in brackets', () => {
    render(<TransactionForm />);

    expect(screen.getByLabelText('Total amount paid')).toBeInTheDocument();
    expect(screen.getByLabelText('Transaction date')).toBeInTheDocument();
    openDetails();
    expect(screen.getByLabelText('Broker fee')).toBeInTheDocument();
    expect(screen.getByLabelText('Stock, fund or crypto')).toBeInTheDocument();
  });

  it('puts the typing hint inside the search box, not in its label', () => {
    render(<TransactionForm />);

    expect(screen.getByPlaceholderText(/Type 3\+ letters/)).toBeInTheDocument();
    expect(screen.queryByText(/Type 3\+ letters \)/)).not.toBeInTheDocument();
  });

  it('calls what comes back from a sale "Total amount received"', () => {
    render(<TransactionForm />);
    fireEvent.click(screen.getByRole('button', { name: /Sell/ }));

    expect(screen.queryByLabelText('Total amount paid')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Total amount received')).toBeInTheDocument();
  });
});

describe('TransactionForm: crypto is an asset class, never a sector', () => {
  it('keeps the details open while the fee in them is wrong', () => {
    render(<TransactionForm />);
    openDetails();
    fireEvent.change(screen.getByLabelText('Broker fee'), { target: { value: '-1' } });
    fireEvent.click(screen.getByRole('button', { name: /Details/ }));
    expect(screen.getByLabelText('Broker fee')).toBeInvalid();
  });

  it('offers no sector once crypto is the class', () => {
    render(<TransactionForm />);
    openDetails();
    expect(screen.getByLabelText('Sector')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Asset Class'), { target: { value: 'Crypto' } });

    expect(screen.queryByLabelText('Sector')).not.toBeInTheDocument();
  });

  it('never lists Crypto among the sectors', () => {
    render(<TransactionForm />);
    openDetails();

    const options = [...screen.getByLabelText('Sector').querySelectorAll('option')].map((option) => option.value);
    expect(options).not.toContain('Crypto');
  });

  it('takes a search result that names crypto as its sector as a crypto holding with no sector', async () => {
    server.mockImplementation(() => answer({ success: true }));
    search([{ symbol: 'BTC-USD', name: 'Bitcoin', assetClass: 'Cryptocurrency', sector: 'Crypto' }]);
    render(<TransactionForm />);

    fireEvent.change(screen.getByPlaceholderText(/SAN.MC, AAPL, NVDA/i), { target: { value: 'BTC' } });
    fireEvent.click(await screen.findByText('BTC-USD'));
    fireEvent.change(screen.getByLabelText('Total amount paid'), { target: { value: '500' } });
    openDetails();

    expect(screen.getByLabelText('Asset Class')).toHaveValue('Crypto');
    expect(screen.queryByLabelText('Sector')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Save transaction' }));
    await waitFor(() => expect(server).toHaveBeenCalledTimes(1));
    expect(posted()).toMatchObject({ assetClass: 'Crypto' });
    expect(posted().sector).toBeUndefined();
  });
});

describe('TransactionForm: the person\'s own currency', () => {
  it('records the transaction in the currency it was given', async () => {
    server.mockImplementation(() => answer({ success: true }));
    render(<TransactionForm currency="USD" />);

    fireEvent.change(screen.getByPlaceholderText(/SAN.MC, AAPL, NVDA/i), { target: { value: 'AAPL' } });
    fireEvent.change(screen.getByLabelText('Total amount paid'), { target: { value: '1800' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save transaction' }));

    await waitFor(() => expect(server).toHaveBeenCalledTimes(1));
    expect(posted().currency).toBe('USD');
  });

  it('keeps euros when nothing else is said', async () => {
    server.mockImplementation(() => answer({ success: true }));
    render(<TransactionForm />);

    fireEvent.change(screen.getByPlaceholderText(/SAN.MC, AAPL, NVDA/i), { target: { value: 'AAPL' } });
    fireEvent.change(screen.getByLabelText('Total amount paid'), { target: { value: '1800' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save transaction' }));

    await waitFor(() => expect(server).toHaveBeenCalledTimes(1));
    expect(posted().currency).toBe('EUR');
  });
});

describe('TransactionForm: Escape closes the list before it closes the dialog', () => {
  it('keeps the press away from the dialog while the suggestions are open', async () => {
    search([{ symbol: 'AAPL', name: 'Apple Inc.', assetClass: 'Stock', sector: 'Technology' }]);
    render(<TransactionForm />);
    const box = screen.getByPlaceholderText(/SAN.MC, AAPL, NVDA/i);

    fireEvent.change(box, { target: { value: 'AAP' } });
    await screen.findByText('Apple Inc.');

    const stopped = !fireEvent.keyDown(box, { key: 'Escape' });

    expect(stopped).toBe(true);
    expect(screen.queryByText('Apple Inc.')).not.toBeInTheDocument();
  });

  it('lets the press through when there is no list to close', () => {
    render(<TransactionForm />);
    const box = screen.getByPlaceholderText(/SAN.MC, AAPL, NVDA/i);

    expect(fireEvent.keyDown(box, { key: 'Escape' })).toBe(true);
  });
});

describe('TransactionForm: what the asset search fills in', () => {
  const pick = async (result: { symbol: string; name: string; assetClass: string; sector: string }) => {
    server.mockImplementation(() => answer({ success: true }));
    search([result]);
    render(<TransactionForm />);
    fireEvent.change(screen.getByPlaceholderText(/SAN.MC, AAPL, NVDA/i), { target: { value: result.symbol } });
    fireEvent.click(await screen.findByText(result.name));
    fireEvent.change(screen.getByLabelText('Total amount paid'), { target: { value: '500' } });
  };
  const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save transaction' }));

  it('fills in the region the symbol names, not always Europe', async () => {
    await pick({ symbol: 'AAPL', name: 'Apple Inc.', assetClass: 'Stock', sector: 'Technology' });
    openDetails();

    expect(screen.getByLabelText('Region / Geography')).toHaveValue('North America');
    save();
    await waitFor(() => expect(server).toHaveBeenCalledTimes(1));
    expect(posted().region).toBe('North America');
  });

  it('saves the sector it shows when the search names one that is not on the list', async () => {
    await pick({ symbol: 'GOOGL', name: 'Alphabet Inc.', assetClass: 'Stock', sector: 'Communication Services' });
    openDetails();

    expect(screen.getByLabelText('Sector')).toHaveValue('Other');
    save();
    await waitFor(() => expect(server).toHaveBeenCalledTimes(1));
    expect(posted().sector).toBe('Other');
  });

  it('asks for the region of a fund, which its exchange does not tell, and saves nothing without it', async () => {
    await pick({ symbol: 'VUAA.DE', name: 'Vanguard S&P 500', assetClass: 'ETF', sector: 'General Market' });

    expect(screen.getByLabelText('Region / Geography')).toHaveValue('');
    const button = screen.getByRole('button', { name: 'Save transaction' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAccessibleDescription('To save, choose the region this is in.');
    fireEvent.submit(button.closest('form')!);
    expect(server).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Region / Geography'), { target: { value: 'North America' } });
    save();
    await waitFor(() => expect(server).toHaveBeenCalledTimes(1));
    expect(posted().region).toBe('North America');
  });
});

describe('TransactionForm: it records, it does not move money', () => {
  it('says so, and says what the fee does for each kind', () => {
    render(<TransactionForm />);

    expect(screen.getByText('For your records only. No trade or transfer is made.')).toBeInTheDocument();
    openDetails();
    expect(screen.getByLabelText('Broker fee')).toHaveAccessibleDescription('Added to the total paid.');
    for (const [type, amount, hint] of [
      ['Deposit', 'Amount deposited', 'Taken off what reaches your cash.'],
      ['Withdraw', 'Amount withdrawn', 'Taken from your cash on top of the amount.'],
    ]) {
      fireEvent.click(screen.getByRole('button', { name: type }));
      expect(screen.getByRole('button', { name: type })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByLabelText(amount)).toBeInTheDocument();
      // Each kind starts folded again.
      expect(screen.getByRole('button', { name: /^Details/ })).toHaveAttribute('aria-expanded', 'false');
      openDetails();
      expect(screen.getByLabelText('Broker fee')).toHaveAccessibleDescription(hint);
    }
  });
});
