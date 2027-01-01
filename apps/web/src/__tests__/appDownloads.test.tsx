import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';
import { writeStoredUser } from '../lib/storedUser';
import { createMemoryStorage } from '../test/memoryStorage';

// The profile page is fetched when first opened: here that fetch fails.
vi.mock('../components/profile/ProfilePage', () => {
  throw new Error('download failed');
});

describe('a screen that cannot be downloaded', () => {
  it('says so, with a way to try again, instead of leaving the page empty', async () => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 500 }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    writeStoredUser({ id: 'u1', name: 'Ana', country: 'Spain', isAdmin: false, hasPasskey: false, isGuest: false });
    window.location.hash = '#/profile';

    render(<App />);

    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    window.location.hash = '';
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
});
