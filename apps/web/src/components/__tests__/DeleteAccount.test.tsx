import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStorage } from '../../test/memoryStorage';
import DeleteAccount from '../profile/DeleteAccount';

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
  localStorage.setItem('auth_token', 'token-1');
});
afterEach(() => vi.unstubAllGlobals());

const answering = (status: number) => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: status < 400, status, statusText: '', json: async () => null });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};
const open = () => fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }));

describe('DeleteAccount', () => {
  it('explains what goes and deletes nothing until confirmed', () => {
    const fetchMock = answering(204);
    render(<DeleteAccount onDeleted={vi.fn()} />);

    open();
    expect(screen.getByText(/this cannot be undone/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('deletes the account of the session, once, and says so to its owner', async () => {
    const fetchMock = answering(204);
    const onDeleted = vi.fn();
    render(<DeleteAccount onDeleted={onDeleted} />);

    open();
    const confirm = screen.getByRole('button', { name: 'Delete everything' });
    fireEvent.click(confirm);
    fireEvent.click(confirm);

    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]).toEqual(['/api/account', expect.objectContaining({ method: 'DELETE', headers: expect.objectContaining({ Authorization: 'Bearer token-1' }) })]);
  });

  it('keeps the person in, and says so, when the server does not delete it', async () => {
    answering(500);
    const onDeleted = vi.fn();
    render(<DeleteAccount onDeleted={onDeleted} />);

    open();
    fireEvent.click(screen.getByRole('button', { name: 'Delete everything' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Your account was not deleted');
    expect(onDeleted).not.toHaveBeenCalled();
  });
});
