import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isPrivacyPath } from '../../lib/privacyPath';
import PrivacyPage from '../PrivacyPage';

const appConfig = vi.hoisted(() => ({ demoEnabled: true, captchaSiteKey: null, contactEmail: null as string | null }));
vi.mock('../../hooks/useAppConfig', () => ({ useAppConfig: () => appConfig }));

beforeEach(() => {
  appConfig.contactEmail = null;
});

describe('PrivacyPage', () => {
  it('says what is stored, what is encrypted, how long backups stay and how to delete the account', () => {
    render(<PrivacyPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'Privacy' })).toBeInTheDocument();
    expect(screen.getByText(/the email address itself is not stored/i)).toBeInTheDocument();
    expect(screen.getByText(/amounts, names, addresses and notes are encrypted/i)).toBeInTheDocument();
    expect(screen.getByText(/removed after 90 days/i)).toBeInTheDocument();
    expect(screen.getByText(/the new account starts empty/i)).toBeInTheDocument();
    expect(screen.getByText(/"Delete my account" removes your account/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Portfolio Tracker' })).toHaveAttribute('href', '/');
  });

  it('names the contact address only when the server has one', () => {
    const { unmount } = render(<PrivacyPage />);
    expect(screen.queryByRole('heading', { name: 'Contact' })).not.toBeInTheDocument();
    unmount();

    appConfig.contactEmail = 'privacy@example.com';
    render(<PrivacyPage />);
    expect(screen.getByRole('link', { name: 'privacy@example.com' })).toHaveAttribute('href', 'mailto:privacy@example.com');
  });

  it('is at /privacy, with or without a trailing slash, and nowhere else', () => {
    expect(['/privacy', '/privacy/', '/', '/privacy-terms'].map(isPrivacyPath)).toEqual([true, true, false, false]);
  });
});
