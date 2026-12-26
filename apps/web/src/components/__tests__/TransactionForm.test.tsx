import '@testing-library/jest-dom';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { openDetails } from '../../test/formHelpers';
import TransactionForm from '../TransactionForm';

describe('TransactionForm Autocomplete & Keyboard Controls', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('should render Quantity input field allowing decimal values', () => {
    render(<TransactionForm />);

    const quantityInput = screen.getByPlaceholderText(/10.5 or 0.025/i);
    expect(quantityInput).toBeInTheDocument();
    expect(quantityInput).toHaveAttribute('type', 'number');
    expect(quantityInput).toHaveAttribute('step', 'any');
  });

  it('should trigger autocomplete fetch when user types 3+ characters', async () => {
    const mockSearchResults = [
      { symbol: 'VUAA.DE', name: 'Vanguard S&P 500 UCITS ETF', assetClass: 'ETF', sector: 'General Market' },
      { symbol: 'VUAA.L', name: 'Vanguard S&P 500 UCITS ETF USD', assetClass: 'ETF', sector: 'General Market' },
    ];

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockSearchResults,
    });

    render(<TransactionForm />);

    const symbolInput = screen.getByPlaceholderText(/SAN.MC, AAPL, NVDA/i);
    fireEvent.change(symbolInput, { target: { value: 'VUA' } });

    await waitFor(() => {
      expect(screen.getByText('VUAA.DE')).toBeInTheDocument();
    });

    expect(screen.getByText('Vanguard S&P 500 UCITS ETF')).toBeInTheDocument();
  });

  it('should select an item from dropdown on click and close dropdown', async () => {
    const mockSearchResults = [
      { symbol: 'SAN.MC', name: 'Banco Santander, S.A.', assetClass: 'Stock', sector: 'Financials' },
    ];

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockSearchResults,
    });

    render(<TransactionForm />);

    const symbolInput = screen.getByPlaceholderText(/SAN.MC, AAPL, NVDA/i) as HTMLInputElement;
    fireEvent.change(symbolInput, { target: { value: 'SAN' } });

    await waitFor(() => {
      expect(screen.getByText('SAN.MC')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('SAN.MC'));

    expect(symbolInput.value).toBe('SAN.MC');
    expect(screen.queryByText('Banco Santander, S.A.')).not.toBeInTheDocument();
  });

  it('should navigate dropdown items using ArrowDown and select with Enter key', async () => {
    const mockSearchResults = [
      { symbol: 'AAPL', name: 'Apple Inc.', assetClass: 'Stock', sector: 'Technology' },
      { symbol: 'AMZN', name: 'Amazon.com Inc.', assetClass: 'Stock', sector: 'Consumer' },
    ];

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockSearchResults,
    });

    render(<TransactionForm />);

    const symbolInput = screen.getByPlaceholderText(/SAN.MC, AAPL, NVDA/i) as HTMLInputElement;
    fireEvent.change(symbolInput, { target: { value: 'AAP' } });

    await waitFor(() => {
      expect(screen.getByText('AAPL')).toBeInTheDocument();
    });

    // Press ArrowDown to highlight second item (AMZN)
    fireEvent.keyDown(symbolInput, { key: 'ArrowDown' });
    // Press Enter to select
    fireEvent.keyDown(symbolInput, { key: 'Enter' });

    expect(symbolInput.value).toBe('AMZN');
  });
});

describe('TransactionForm: the Sold tab only sells what is owned', () => {
  const held = [
    { symbol: 'AAPL', name: 'Apple Inc.', quantity: 10, assetClass: 'Equity', sector: 'Technology', region: 'North America' },
    { symbol: 'VUAA.DE', name: 'Vanguard S&P 500', quantity: 2.5, assetClass: 'ETF', sector: 'Diversified', region: 'Global' },
  ];

  const openSold = (positions = held) => {
    render(<TransactionForm positions={positions} />);
    fireEvent.click(screen.getByRole('button', { name: /Sell/ }));
  };

  const pick = (symbol: string) => {
    fireEvent.focus(screen.getByPlaceholderText('Search what you own'));
    fireEvent.mouseDown(screen.getByRole('option', { name: new RegExp(symbol) }));
  };

  it('replaces the free ticker search with a list of holdings, each with its available units', () => {
    openSold();
    expect(screen.queryByPlaceholderText(/SAN.MC, AAPL, NVDA/i)).not.toBeInTheDocument();
    fireEvent.focus(screen.getByPlaceholderText('Search what you own'));
    expect(screen.getByRole('option', { name: /AAPL.*Available: 10 units/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /VUAA\.DE.*Available: 2\.5 units/ })).toBeInTheDocument();
  });

  it('says nothing can be sold, and cannot be confirmed, with no open positions', () => {
    openSold([]);
    expect(screen.getByText('You do not hold anything you can sell yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save transaction' })).toHaveAttribute('aria-disabled', 'true');
    // There is nothing to choose, so nothing is asked for.
    expect(screen.queryByText(/^To save/)).not.toBeInTheDocument();
  });

  it('shows nothing about asset class, sector or region until a holding is picked, then shows them as plain text', () => {
    openSold();
    openDetails();
    expect(screen.queryByLabelText('About what you are selling')).not.toBeInTheDocument();
    expect(screen.queryByText('Asset Class')).not.toBeInTheDocument();

    pick('VUAA');
    const facts = within(screen.getByLabelText('About what you are selling'));
    expect(facts.getByText('ETF')).toBeInTheDocument();
    expect(facts.getByText('Many industries')).toBeInTheDocument();
    expect(facts.getByText('Global')).toBeInTheDocument();
    // Only the holding search is left to type into: nothing to change about what is being sold.
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
  });

  it('reads an older asset class word as the class on the one list', () => {
    openSold();
    pick('AAPL');
    // Folded, the line under the form already says what will be recorded.
    expect(screen.getByRole('button', { name: /^Details/ })).toHaveTextContent('Stock · Technology · North America');
    openDetails();
    expect(within(screen.getByLabelText('About what you are selling')).getByText('Stock')).toBeInTheDocument();
  });

  it('fills the quantity with everything held when MAX is pressed', () => {
    openSold();
    pick('VUAA');
    expect(screen.getByText('Available: 2.5 units')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'MAX' }));
    expect(screen.getByPlaceholderText(/10.5 or 0.025/i)).toHaveValue(2.5);
  });

  it('blocks a quantity above what is held, with a reason', () => {
    openSold();
    pick('AAPL');
    fireEvent.change(screen.getByPlaceholderText(/10.5 or 0.025/i), { target: { value: '11' } });
    fireEvent.change(screen.getByPlaceholderText(/1500.00/), { target: { value: '100' } });
    expect(screen.getByRole('alert')).toHaveTextContent('You only hold 10 units.');
    expect(screen.getByRole('button', { name: 'Save transaction' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Save transaction' })).toHaveAccessibleDescription('To save, correct the quantity.');
  });

  it('allows confirming a sale once its units and what came back are in', () => {
    openSold();
    pick('AAPL');
    fireEvent.change(screen.getByPlaceholderText(/10.5 or 0.025/i), { target: { value: '4' } });
    expect(screen.getByRole('button', { name: 'Save transaction' })).toHaveAttribute('aria-disabled', 'true');

    fireEvent.change(screen.getByPlaceholderText(/1500.00/), { target: { value: '100' } });
    expect(screen.getByRole('button', { name: 'Save transaction' })).not.toHaveAttribute('aria-disabled');
  });
});

describe('TransactionForm: it can be saved only once it is complete', () => {
  const save = () => screen.getByRole('button', { name: 'Save transaction' });
  const instrument = () => screen.getByPlaceholderText(/SAN.MC, AAPL, NVDA/i);
  const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });

  beforeEach(() => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => [] });
  });

  it('keeps a purchase waiting, saying what for, until everything is in', () => {
    render(<TransactionForm />);
    expect(save()).toHaveAttribute('aria-disabled', 'true');
    expect(save()).toHaveAccessibleDescription('To save, choose a stock, fund or crypto.');

    type(instrument(), 'AAPL');
    expect(save()).toHaveAttribute('aria-disabled', 'true');
    expect(save()).toHaveAccessibleDescription('To save, enter the amount.');

    type(screen.getByLabelText('Total amount paid'), '1800');
    expect(save()).not.toHaveAttribute('aria-disabled');
    expect(save()).not.toHaveAccessibleDescription();
    expect(screen.queryByText(/^To save/)).not.toBeInTheDocument();
  });

  it.each([
    ['Deposit', 'Amount deposited'],
    ['Withdraw', 'Amount withdrawn'],
  ])('keeps a %s waiting for its amount', (kind, amount) => {
    render(<TransactionForm />);
    fireEvent.click(screen.getByRole('button', { name: kind }));
    expect(save()).toHaveAttribute('aria-disabled', 'true');

    type(screen.getByLabelText(amount), '0');
    expect(save()).toHaveAttribute('aria-disabled', 'true');

    type(screen.getByLabelText(amount), '500');
    expect(save()).not.toHaveAttribute('aria-disabled');
  });

  it('stays in reach while it waits: it takes focus, sending saves nothing, and the line is announced', async () => {
    render(<TransactionForm />);
    const sent = () => vi.mocked(globalThis.fetch).mock.calls.filter(([url]) => url === '/api/transactions');
    const send = () => act(async () => void fireEvent.submit(save().closest('form')!));
    type(instrument(), 'AAPL');

    save().focus();
    expect(save()).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('To save, enter the amount.');
    await send();
    expect(sent()).toHaveLength(0);

    // The same sending does save once it is complete, so the check above means something.
    type(screen.getByLabelText('Total amount paid'), '1800');
    await send();
    expect(sent()).toHaveLength(1);
  });

  it('waits again when something that was in is taken out', () => {
    render(<TransactionForm />);
    type(instrument(), 'AAPL');
    type(screen.getByLabelText('Total amount paid'), '1800');
    expect(save()).not.toHaveAttribute('aria-disabled');

    for (const [label, hint] of [
      ['Quantity', 'To save, enter the quantity.'],
      ['Transaction date', 'To save, enter the date.'],
    ]) {
      const field = screen.getByLabelText(label) as HTMLInputElement;
      const was = field.value;
      type(field, '');
      expect(save()).toHaveAttribute('aria-disabled', 'true');
      expect(save()).toHaveAccessibleDescription(hint);
      type(field, was);
      expect(save()).not.toHaveAttribute('aria-disabled');
    }
  });
});

describe('TransactionForm search list after the text changes', () => {
  it('puts the list away when the text is too short, and does not bring the old one back', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ symbol: 'SAN.MC', name: 'Banco Santander, S.A.', assetClass: 'Stock', sector: 'Financials' }],
    });
    render(<TransactionForm />);
    const symbolInput = screen.getByPlaceholderText(/SAN.MC, AAPL, NVDA/i);
    fireEvent.change(symbolInput, { target: { value: 'SAN' } });
    await screen.findByText('SAN.MC');

    fireEvent.change(symbolInput, { target: { value: 'SA' } });
    expect(screen.queryByText('SAN.MC')).not.toBeInTheDocument();

    fireEvent.change(symbolInput, { target: { value: 'XYZ' } });
    expect(screen.queryByText('SAN.MC')).not.toBeInTheDocument();
  });
});
