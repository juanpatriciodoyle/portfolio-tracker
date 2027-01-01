import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authorizedFetch } from '../../lib/authorizedFetch';
import TransactionForm from '../TransactionForm';

vi.mock('../../lib/authorizedFetch', () => ({ authorizedFetch: vi.fn(), readAuthToken: vi.fn() }));

afterEach(cleanup);

describe('looking up a symbol', () => {
  it('asks the market as the signed-in person, and fills in what is picked', async () => {
    vi.mocked(authorizedFetch).mockResolvedValue({ ok: true, json: async () => [{ symbol: 'AAPL', name: 'Apple Inc.', assetClass: 'Stock', sector: 'Technology' }] } as Response);
    render(<TransactionForm />);

    fireEvent.change(screen.getByPlaceholderText(/AAPL/), { target: { value: 'app' } });
    fireEvent.click(await screen.findByText('Apple Inc.'));

    expect(authorizedFetch).toHaveBeenCalledWith('/api/market/search?q=app');
    expect(screen.getByDisplayValue('AAPL')).toBeTruthy();
    expect(screen.queryByText('Apple Inc.')).toBeNull();
  });
});
