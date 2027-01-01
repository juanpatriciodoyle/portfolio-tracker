import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Root from '../Root';

// The page is fetched when first opened: here that fetch fails.
vi.mock('../TermsPage', () => {
  throw new Error('download failed');
});

afterEach(() => {
  window.history.replaceState(null, '', '/');
  vi.restoreAllMocks();
});

describe('Root when a page cannot be downloaded', () => {
  it('offers to try again, which loads the page afresh', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => undefined);
    window.history.replaceState(null, '', '/terms');
    render(<Root app={<p>the app</p>} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
