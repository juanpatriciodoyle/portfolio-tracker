import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TransactionForm from '../TransactionForm';

const server = vi.fn<(path: string, init?: RequestInit) => Promise<Response>>();

beforeEach(() => vi.stubGlobal('fetch', server));
afterEach(cleanup);

describe('looking up a symbol', () => {
  it('asks the market as the signed-in person, and fills in what is picked', async () => {
    server.mockResolvedValue({ ok: true, json: async () => [{ symbol: 'AAPL', name: 'Apple Inc.', assetClass: 'Stock', sector: 'Technology' }] } as Response);
    render(<TransactionForm />);

    fireEvent.change(screen.getByPlaceholderText(/AAPL/), { target: { value: 'app' } });
    fireEvent.click(await screen.findByText('Apple Inc.'));

    expect(server).toHaveBeenCalledWith('/api/market/search?q=app', expect.anything());
    expect(screen.getByDisplayValue('AAPL')).toBeTruthy();
    expect(screen.queryByText('Apple Inc.')).toBeNull();
  });

  it('ignores an answer about earlier text that arrives last', async () => {
    const found = (name: string) => ({ ok: true, json: async () => [{ symbol: name.toUpperCase(), name, assetClass: 'Stock', sector: 'Technology' }] }) as Response;
    let answerFirst: (response: Response) => void = () => {};
    server.mockImplementationOnce(() => new Promise((resolve) => (answerFirst = resolve))).mockResolvedValueOnce(found('Second'));
    render(<TransactionForm />);

    const box = screen.getByPlaceholderText(/AAPL/);
    server.mockClear();
    fireEvent.change(box, { target: { value: 'app' } });
    await vi.waitFor(() => expect(server).toHaveBeenCalledTimes(1));
    fireEvent.change(box, { target: { value: 'appl' } });
    await screen.findByText('Second');
    await act(async () => answerFirst(found('First')));

    expect(screen.getByText('Second')).toBeTruthy();
    expect(screen.queryByText('First')).toBeNull();
  });
});
