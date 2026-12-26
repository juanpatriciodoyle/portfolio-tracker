import '@testing-library/jest-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PhaseComparisonResponse, TimelineEntryDto } from '../../../contracts';
import { COMPARISON_NARROW_QUERY } from '../../../lib/breakpoints';
import { makeEntry } from '../../../test/fixtures';
import PhaseComparisonTable from '../PhaseComparisonTable';

type Answer = Extract<PhaseComparisonResponse, { comparable: true }>;

const porto = makeEntry({ phaseId: 'p3', city: 'Porto', countryCode: 'PT', startDate: '2017-01-01', endDate: '2019-12-31', status: 'past', monthlyFixedCostsMinor: 90000 });
const lisbon = makeEntry({ phaseId: 'p2', city: 'Lisbon', countryCode: 'PT', startDate: '2020-01-01', endDate: '2022-08-31', status: 'past', monthlyFixedCostsMinor: 125000 });
const madrid = makeEntry({ phaseId: 'p1', city: 'Madrid' });
const buenosAires = makeEntry({ phaseId: 'p4', city: 'Buenos Aires', countryCode: 'AR', startDate: '2024-01-01', currency: 'ARS' });

const figures = (entry: TimelineEntryDto, monthlyFixedCostsMinor: number): Answer['homes'][number] => ({
  phaseId: entry.phaseId,
  monthlyIncomeMinor: 500000000,
  monthlyFixedCostsMinor,
  savingsCapacityMinor: 500000000 - monthlyFixedCostsMinor,
  fixedCostsByCategoryMinor: { ...entry.fixedCostsByCategoryMinor, RENT: monthlyFixedCostsMinor },
});

const inPesos: Answer = {
  comparable: true,
  currency: 'ARS',
  homes: [figures(lisbon, 200000000), figures(buenosAires, 150000000)],
  rateSources: [{ currency: 'ARS', source: 'BCRA_OFFICIAL' }],
};

const renderTable = (props: Partial<ComponentProps<typeof PhaseComparisonTable>> = {}) => {
  const onToggle = vi.fn();
  const onClose = vi.fn();
  const view = render(
    <PhaseComparisonTable entries={[madrid, lisbon]} others={[porto]} state={{ status: 'idle' }} onToggle={onToggle} onClose={onClose} {...props} />
  );
  return { ...view, onToggle, onClose };
};

const barsIn = (row: HTMLElement) => row.querySelectorAll('.phase-bar__fill').length;

describe('PhaseComparisonTable', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lays two homes out as columns, earliest first, with a difference and no bars', () => {
    renderTable();

    expect(screen.getAllByRole('columnheader')).toHaveLength(3);
    expect(screen.getByRole('columnheader', { name: '🇵🇹 Lisbon 2020 – 2022' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: '🇪🇸 Madrid 2022 – now' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Difference' })).toBeInTheDocument();
    const row = screen.getByRole('row', { name: 'Fixed costs €1,250 €1,500 +€250' });
    expect(barsIn(row)).toBe(0);
    expect(screen.getByRole('heading', { level: 2, name: 'Comparing 2 homes' })).toBeInTheDocument();
  });

  it('marks a difference that goes up apart from one that goes down', () => {
    const difference = (view: ReturnType<typeof renderTable>) => view.container.querySelector('[data-row="fixed-costs"] .compare-table__difference');

    const up = renderTable();
    expect(difference(up)).toHaveClass('compare-table__difference--up');
    up.unmount();

    const down = renderTable({ entries: [madrid, { ...lisbon, startDate: '2024-01-01' }] });
    expect(difference(down)).toHaveTextContent('-€250');
    expect(difference(down)).toHaveClass('compare-table__difference--down');
  });

  it('keeps the same layout for three homes, without the difference', () => {
    renderTable({ entries: [madrid, lisbon, porto], others: [] });

    expect(screen.queryByRole('columnheader', { name: 'Difference' })).not.toBeInTheDocument();
    expect(barsIn(screen.getByRole('row', { name: 'Fixed costs €900 €1,250 €1,500' }))).toBe(3);
  });

  it('draws no bar where nothing was recorded', () => {
    const owned = { ...lisbon, fixedCostsByCategoryMinor: { ...lisbon.fixedCostsByCategoryMinor, RENT: 0 } };
    renderTable({ entries: [owned, madrid, porto] });

    const row = screen.getByRole('row', { name: 'Rent €1,200 Not added €1,200' });
    expect(barsIn(row)).toBe(2);
  });

  it('leaves a difference that cannot be worked out in the plain colour', () => {
    const owned = { ...lisbon, fixedCostsByCategoryMinor: { ...lisbon.fixedCostsByCategoryMinor, RENT: 0 } };
    renderTable({ entries: [owned, madrid] });

    const row = screen.getByRole('row', { name: 'Rent Not added €1,200 —' });
    expect(row.querySelector('.compare-table__difference')).toHaveAttribute('class', 'compare-table__difference');
  });

  it('offers the homes that are not in it, up to four', () => {
    const { onToggle, rerender } = renderTable();

    fireEvent.click(screen.getByRole('button', { name: 'Add Porto to the comparison' }));
    expect(onToggle).toHaveBeenCalledWith('p3');

    const faro = { ...porto, phaseId: 'p5', city: 'Faro' };
    rerender(<PhaseComparisonTable entries={[madrid, lisbon, porto, faro]} others={[buenosAires]} state={{ status: 'idle' }} onToggle={onToggle} onClose={vi.fn()} />);

    expect(screen.queryByRole('button', { name: /to the comparison/ })).not.toBeInTheDocument();
  });

  it('keeps the keyboard in the comparison when the button just pressed leaves with its change', () => {
    const shown = vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => undefined);
    renderTable();

    for (const name of ['Add Porto to the comparison', 'Remove Lisbon from the comparison']) {
      screen.getByRole('button', { name }).focus();
      fireEvent.click(screen.getByRole('button', { name }));

      expect(screen.getByRole('heading', { level: 2, name: 'Comparing 2 homes' })).toHaveFocus();
    }
    // And the title is brought into view, where the focus is.
    expect(shown.mock.contexts).toContain(screen.getByRole('heading', { level: 2, name: 'Comparing 2 homes' }));
    shown.mockRestore();
  });

  it('tells two homes of one city apart on the buttons', () => {
    renderTable({ others: [{ ...porto, city: 'Madrid' }] });

    expect(screen.getByRole('button', { name: 'Add Madrid (2017) to the comparison' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Madrid (2022) from the comparison' })).toBeInTheDocument();
  });

  it('takes a home out from its column, and closes', () => {
    const { onToggle, onClose } = renderTable();

    fireEvent.click(screen.getByRole('button', { name: 'Remove Lisbon from the comparison' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close comparison' }));

    expect(onToggle).toHaveBeenCalledWith('p2');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows the server’s figures for homes in different currencies, with the conversion and the rate under the table', () => {
    renderTable({ entries: [buenosAires, lisbon], state: { status: 'ready', comparison: inPesos } });

    expect(screen.getByRole('row', { name: /^Fixed costs ARS 2,000,000 ARS 1,500,000 -ARS 500,000$/ })).toBeInTheDocument();
    const note = screen.getByText('Amounts shown in ARS, converted at the official rate.');
    const table = screen.getByRole('table');
    expect(table.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('ARS · Official rate')).toBeInTheDocument();
  });

  it('adds no conversion note when the homes share a currency', () => {
    renderTable();

    expect(screen.queryByText(/converted at/)).not.toBeInTheDocument();
  });

  it('says the currency once on a narrow screen, and leaves the amounts bare', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === COMPARISON_NARROW_QUERY, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
    renderTable();

    expect(screen.getByText('Amounts in EUR')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: 'Fixed costs 1,250 1,500 +250' })).toBeInTheDocument();
  });

  it('keeps the currency on every amount where there is room', () => {
    renderTable();

    expect(screen.queryByText('Amounts in EUR')).not.toBeInTheDocument();
  });

  it('says it is working until the first answer', () => {
    renderTable({ entries: [buenosAires, lisbon], state: { status: 'loading', previous: null } });

    expect(screen.getByRole('status')).toHaveTextContent('Comparing…');
    expect(screen.getByRole('region', { name: 'Comparison of living phases' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('keeps the homes of the last answer on screen while another is added', () => {
    renderTable({ entries: [buenosAires, lisbon, porto], others: [], state: { status: 'loading', previous: inPesos } });

    const table = screen.getByRole('table');
    expect(within(table).queryByRole('columnheader', { name: /Porto/ })).not.toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: /Lisbon/ })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Comparison of living phases' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('Comparing…')).not.toBeInTheDocument();
  });

  it('says there is no exchange rate right now', () => {
    renderTable({ entries: [buenosAires, lisbon], state: { status: 'ready', comparison: { comparable: false, reason: 'FX_REQUIRED', currencies: ['EUR', 'ARS'] } } });

    expect(screen.getByText(/different currencies \(EUR, ARS\) and no exchange rate is available/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows what went wrong', () => {
    renderTable({ entries: [buenosAires, lisbon], state: { status: 'error', message: 'Could not reach the server.' } });

    expect(screen.getByRole('alert')).toHaveTextContent('Could not reach the server.');
  });
});
