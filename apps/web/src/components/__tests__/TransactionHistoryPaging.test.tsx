import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeTransaction, transactionPage } from '../../test/fixtures';
import TransactionHistoryTable from '../TransactionHistoryTable';

const rows = Array.from({ length: 12 }, (_, i) => makeTransaction({ id: `t${i + 1}`, symbol: `SYM${i + 1}`, date: new Date(Date.UTC(2024, 0, i + 1)).toISOString() }));
const server = vi.fn<(path: string) => Promise<Response>>();
const answer = async (path: string) => new Response(JSON.stringify(transactionPage(rows, path)));

beforeEach(() => {
  server.mockReset();
  server.mockImplementation(answer);
  vi.stubGlobal('fetch', server);
});

describe('paged history when a page does not arrive', () => {
  it('keeps the page on screen, and the same button asks for it again', async () => {
    render(<TransactionHistoryTable userId="u" />);
    await screen.findByText('SYM12');
    server.mockImplementationOnce(async () => new Response('{}', { status: 500 }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(server).toHaveBeenCalledTimes(2));
    expect(screen.getByText('SYM12')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument();
    expect(screen.getByText('SYM7')).toBeInTheDocument();
  });
});

describe('a search that finds nothing', () => {
  it('says so, and not that nothing was ever logged', async () => {
    render(<TransactionHistoryTable userId="u" />);
    await screen.findByText('SYM12');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'zzz' } });
    expect(await screen.findByText('No transactions match your search.')).toBeInTheDocument();
    expect(screen.queryByText(/No transactions logged yet/)).toBeNull();
  });
});
