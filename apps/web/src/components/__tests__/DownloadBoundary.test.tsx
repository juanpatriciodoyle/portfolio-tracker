import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { lazy, Suspense, type ComponentType } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DownloadBoundary from '../DownloadBoundary';

const draw = (Part: ComponentType) =>
  render(
    <>
      <p>around</p>
      <DownloadBoundary fallback={<p>plain</p>}>
        <Suspense fallback={null}>
          <Part />
        </Suspense>
      </DownloadBoundary>
    </>,
  );

describe('DownloadBoundary', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows what was downloaded', async () => {
    draw(lazy(async () => ({ default: () => <p>arrived</p> })));
    expect(await screen.findByText('arrived')).toBeInTheDocument();
    expect(screen.queryByText('plain')).toBeNull();
  });

  it('shows the fallback when the download fails, and leaves the rest of the screen', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    draw(lazy(() => Promise.reject(new Error('Failed to fetch dynamically imported module'))));
    expect(await screen.findByText('plain')).toBeInTheDocument();
    expect(screen.getByText('around')).toBeInTheDocument();
  });
});
