import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setActiveLocale } from '../../i18n/activeLocale';
import { LocaleProvider } from '../../i18n/LocaleProvider';
import NotFoundPage from '../NotFoundPage';
import TermsPage from '../TermsPage';

const config = vi.hoisted(() => ({ contactEmail: null as string | null }));
vi.mock('../../hooks/useAppConfig', () => ({ useAppConfig: () => config }));

beforeEach(() => {
  config.contactEmail = null;
});
afterEach(() => setActiveLocale(null));

const inSpanish = (page: React.ReactNode) => {
  render(<LocaleProvider initial="es-AR">{page}</LocaleProvider>);
};
const headings = () => screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);

describe('TermsPage', () => {
  it('has its ten sections in order, and no contact without an address', () => {
    render(<TermsPage />);
    expect(headings()).toHaveLength(10);
    expect(headings()[2]).toBe('Not financial advice');
    expect(screen.queryByRole('heading', { name: 'Contact' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Portfolio Tracker' })).toHaveAttribute('href', '/');
  });

  it('is written in Argentine Spanish too', () => {
    inSpanish(<TermsPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Términos' })).toBeInTheDocument();
    expect(headings()).toContain('No es asesoramiento financiero');
    expect(screen.getByText(/Se aplica la ley española/)).toBeInTheDocument();
  });
});

describe('NotFoundPage', () => {
  it('is written in Argentine Spanish too', () => {
    inSpanish(<NotFoundPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Página no encontrada' })).toBeInTheDocument();
    expect(screen.getByText('No hay nada en esta dirección.')).toBeInTheDocument();
  });
});
