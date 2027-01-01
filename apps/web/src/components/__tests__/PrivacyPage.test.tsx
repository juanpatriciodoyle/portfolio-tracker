import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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

  it('says who is responsible, on what basis, which rights there are and where to complain', () => {
    render(<PrivacyPage />);

    expect(screen.getByText(/Juan Patricio Doyle runs Portfolio Tracker/)).toBeInTheDocument();
    expect(screen.getByText(/article 6\(1\)\(b\)/)).toBeInTheDocument();
    expect(screen.getByText(/restrict its use or object/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'www.aepd.es' })).toHaveAttribute('href', 'https://www.aepd.es');
    expect(screen.getByText(/which clues you have solved/)).toBeInTheDocument();
    expect(screen.queryByText(/Google Fonts|picture/)).not.toBeInTheDocument();
  });

  it('names the contact address only when the server has one', () => {
    const { unmount } = render(<PrivacyPage />);
    expect(screen.queryByRole('heading', { name: 'Contact' })).not.toBeInTheDocument();
    unmount();

    appConfig.contactEmail = 'privacy@example.com';
    render(<PrivacyPage />);
    expect(screen.getByRole('link', { name: 'privacy@example.com' })).toHaveAttribute('href', 'mailto:privacy@example.com');
  });
});
