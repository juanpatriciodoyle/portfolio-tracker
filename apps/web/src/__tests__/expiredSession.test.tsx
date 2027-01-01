import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { writeStoredUser } from '../lib/storedUser';
import { createMemoryStorage } from '../test/memoryStorage';

// The sign-in screen has tests of its own.
vi.mock('../components/LoginModal', () => ({ default: () => <p>the sign-in screen</p> }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a session past its date', () => {
  it('is dropped by the first refused request, and the page starts again at the sign-in screen', async () => {
    vi.stubGlobal('localStorage', createMemoryStorage({ auth_token: 'old' }));
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: 'expired', code: 'SESSION_EXPIRED' }), { status: 401 }));
    const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => undefined);
    writeStoredUser({ id: 'u1', name: 'Ana', country: 'Spain', isAdmin: false, hasPasskey: true, isGuest: false });

    const first = render(<App />);
    await waitFor(() => expect(reload).toHaveBeenCalled());
    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(localStorage.getItem('auth_user')).toBeNull();

    // What the reload does: everything starts again from what was kept.
    first.unmount();
    render(<App />);
    expect(screen.getByText('the sign-in screen')).toBeInTheDocument();
  });
});
