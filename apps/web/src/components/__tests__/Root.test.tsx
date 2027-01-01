import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pageAt } from '../../lib/privacyPath';
import Root from '../Root';

vi.mock('../../hooks/useAppConfig', () => ({ useAppConfig: () => ({ contactEmail: 'terms@example.com' }) }));

afterEach(() => window.history.replaceState(null, '', '/'));

const open = (address: string) => {
  window.history.replaceState(null, '', address);
  render(<Root app={<p>the app</p>} />);
};

describe('pageAt', () => {
  it('knows the home, its two routes and the legal pages, with or without a trailing slash', () => {
    expect(pageAt('/', '/')).toBe('app');
    expect(pageAt('/', '/profile')).toBe('app');
    // A hash that is no route is a place on the page
    expect(pageAt('/', 'main-content')).toBe('app');
    expect(['/privacy', '/privacy/'].map((path) => pageAt(path, '/'))).toEqual(['privacy', 'privacy']);
    expect(['/terms', '/terms/'].map((path) => pageAt(path, '/'))).toEqual(['terms', 'terms']);
  });

  it('is not found anywhere else', () => {
    expect(['/privacy-terms', '/nothing', '/profile'].map((path) => pageAt(path, '/'))).toEqual(['notFound', 'notFound', 'notFound']);
    expect(pageAt('/', '/nothing')).toBe('notFound');
  });
});

describe('Root', () => {
  it('shows the app at home', () => {
    open('/');
    expect(screen.getByText('the app')).toBeInTheDocument();
  });

  it('shows the terms, with the contact address and the footer', async () => {
    open('/terms');
    expect(await screen.findByRole('heading', { level: 1, name: 'Terms' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Not financial advice' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'terms@example.com' })).toHaveAttribute('href', 'mailto:terms@example.com');
    expect(screen.getByText('© 2026 Juan Patricio Doyle. All rights reserved.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
    expect(screen.queryByText('the app')).not.toBeInTheDocument();
  });

  it.each(['/nothing', '/#/nothing'])('says %s is not found, with a way home', async (address) => {
    open(address);
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Portfolio Tracker' })).toHaveAttribute('href', '/');
  });
});
