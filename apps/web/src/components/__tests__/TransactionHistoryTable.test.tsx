import '@testing-library/jest-dom';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import TransactionHistoryTable from '../TransactionHistoryTable';
import type { TransactionDto } from '../../contracts';
import { makeTransaction, transactionPage } from '../../test/fixtures';

const server = vi.fn<(path: string, init?: RequestInit) => Promise<Response>>();

const makeTx = (n: number): TransactionDto =>
  makeTransaction({ id: `t${n}`, symbol: `SYM${n}`, amount: n, totalAmount: n, date: new Date(Date.UTC(2024, 0, n)).toISOString() });

const answer = (body: unknown) => Promise.resolve({ ok: true, status: 200, json: async () => body } as Response);
const respondWith = (count: number) => server.mockImplementation((path) => answer(transactionPage(Array.from({ length: count }, (_, i) => makeTx(i + 1)), path)));

describe('TransactionHistoryTable pagination', () => {
  beforeEach(() => {
  server.mockReset();
  vi.stubGlobal('fetch', server);
});

  it('shows only the 5 latest operations first, newest on top', async () => {
    respondWith(12);
    render(<TransactionHistoryTable userId="u" />);
    await screen.findByText('SYM12');
    expect(screen.getAllByRole('row')).toHaveLength(6); // header + 5
    expect(screen.getByText('SYM8')).toBeInTheDocument();
    expect(screen.queryByText('SYM7')).not.toBeInTheDocument();
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
  });

  it('pages back through older operations and disables Next on the last page', async () => {
    respondWith(12);
    render(<TransactionHistoryTable userId="u" />);
    await screen.findByText('SYM12');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('SYM7')).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Page 3 of 3');
    expect(screen.getAllByRole('row')).toHaveLength(3); // header + 2
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument();
  });

  it('hides the pagination when everything fits one page', async () => {
    respondWith(3);
    render(<TransactionHistoryTable userId="u" />);
    await screen.findByText('SYM3');
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
  });

  it('returns to the first page when the search changes', async () => {
    respondWith(12);
    render(<TransactionHistoryTable userId="u" />);
    await screen.findByText('SYM12');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Page 2 of 3');
    fireEvent.change(screen.getByPlaceholderText(/search symbol/i), { target: { value: 'europe' } });
    await waitFor(() => expect(screen.getByText('Page 1 of 3')).toBeInTheDocument());
  });
});

describe('TransactionHistoryTable asks the server', () => {
  beforeEach(() => {
    server.mockReset();
    vi.stubGlobal('fetch', server);
  });
  const asked = () => server.mock.calls.map(([path]) => path);

  it('for the first page of five, with no type or search', async () => {
    respondWith(3);
    render(<TransactionHistoryTable userId="u" />);
    await screen.findByText('SYM3');
    expect(asked()).toEqual(['/api/transactions?page=1&pageSize=5']);
  });

  it('for the chosen kind, and once for a word, after a pause in typing', async () => {
    respondWith(3);
    render(<TransactionHistoryTable userId="u" />);
    await screen.findByText('SYM3');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'BOUGHT' } });
    await waitFor(() => expect(asked()).toHaveLength(2));
    for (const typed of ['s', 'sy', 'sym2']) fireEvent.change(screen.getByPlaceholderText(/search symbol/i), { target: { value: typed } });
    await waitFor(() => expect(screen.queryByText('SYM3')).not.toBeInTheDocument());
    expect(asked().slice(1)).toEqual(['/api/transactions?page=1&pageSize=5&type=BOUGHT', '/api/transactions?page=1&pageSize=5&type=BOUGHT&q=sym2']);
  });

  it('ignores an answer that arrives after a newer one was asked for', async () => {
    let late: (response: Response) => void = () => undefined;
    respondWith(3);
    render(<TransactionHistoryTable userId="u" />);
    await screen.findByText('SYM3');
    server.mockImplementation((path) => (path.includes('type=SOLD') ? new Promise<Response>((resolve) => (late = resolve)) : answer(transactionPage([makeTx(9)], path))));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'SOLD' } });
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'ALL' } });
    await screen.findByText('SYM9');
    await act(async () => late(await answer({ items: [makeTx(1)], page: 1, pageSize: 5, total: 1 })));
    expect(screen.queryByText('SYM1')).not.toBeInTheDocument();
  });

  it('shows the page before when removing the last row leaves a page empty', async () => {
    let rows = Array.from({ length: 6 }, (_, i) => makeTx(i + 1));
    server.mockImplementation((path, init) => {
      if (init?.method !== 'DELETE') return answer(transactionPage(rows, path));
      rows = rows.filter((row) => !path.endsWith(`/${row.id}`));
      return answer(undefined);
    });
    render(<TransactionHistoryTable userId="u" />);
    await screen.findByText('SYM6');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('SYM1');
    fireEvent.click(screen.getByRole('button', { name: /^Delete Buy SYM1/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('SYM6')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
  });
});
