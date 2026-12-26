import { CircleMinus, Plus, X } from 'lucide-react';
import { Fragment, useEffect, useId, useRef } from 'react';
import { MAX_COMPARED_PHASES, MIN_COMPARED_PHASES, type LivingPhaseDto, type TimelineEntryDto } from '../../contracts';
import type { ComparisonState } from '../../hooks/usePhaseComparison';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { intlLocale } from '../../i18n/locale';
import { useTranslation } from '../../i18n/useTranslation';
import { COMPARISON_NARROW_QUERY } from '../../lib/breakpoints';
import { formatPercent } from '../../lib/money';
import { prefersReducedMotion } from '../../lib/prefersReducedMotion';
import { barSlide } from '../../lib/scale';
import { buildComparisonTable, describeConversion, homeNames, inAnswerCurrency, SIGNIFICANT_DIFFERENCE } from './comparisonTable';
import { RATE_SOURCE_LABELS } from './labels';

interface PhaseComparisonTableProps {
  /** The homes being compared: two to four. */
  entries: readonly TimelineEntryDto[];
  /** The other homes, offered for adding while there is room. */
  others: readonly TimelineEntryDto[];
  /** Whether rent is owed at all in each home, so an owned one says so. */
  phases?: readonly LivingPhaseDto[];
  /** The server's figures in one currency, asked for only when the homes' currencies differ. */
  state: ComparisonState;
  /** Adds a home to the comparison, or takes one out. */
  onToggle: (phaseId: string) => void;
  onClose: () => void;
  /** True from the tap that opens the comparison until it has been followed here. */
  justOpened?: boolean;
  onShown?: () => void;
}

/** Focus moves to the title, which comes into view clear of the bar at the top (its scroll margin is in `profile.css`). */
function showTitle(title: HTMLHeadingElement | null, where: ScrollIntoViewOptions) {
  title?.focus({ preventScroll: true });
  title?.scrollIntoView?.(where);
}

/** An amount that may take a second line between its currency and its number in a narrow column, and never inside either. */
function Amount({ text }: { text: string }) {
  return (
    <span className="compare-table__amount">
      {text.split(/\s+/).map((part, index) => (
        <Fragment key={index}>
          {index > 0 && ' '}
          <span className="compare-table__part">{part}</span>
        </Fragment>
      ))}
    </span>
  );
}

/** Two to four homes as columns, a bar under each amount. Only what differs by more than a few percent is listed. */
export default function PhaseComparisonTable({ entries, others, phases = [], state, onToggle, onClose, justOpened = false, onShown }: PhaseComparisonTableProps) {
  const { t, locale } = useTranslation();
  const headingId = useId();
  const title = useRef<HTMLHeadingElement>(null);
  // The button just pressed leaves with the change it makes: focus stays in the comparison instead of falling to the page.
  // Pressed far down the table, the title is above the screen and comes back into view.
  const toggle = (phaseId: string) => {
    showTitle(title.current, { block: 'nearest' });
    onToggle(phaseId);
  };
  const currencyOnce = useMediaQuery(COMPARISON_NARROW_QUERY);
  const needsConversion = new Set(entries.map((entry) => entry.currency)).size > 1;
  // While the next answer is on its way, the homes the last one covered stay on screen.
  const answer = state.status === 'ready' ? state.comparison : state.status === 'loading' ? state.previous : null;
  const shown = !needsConversion ? entries : answer?.comparable ? inAnswerCurrency(entries, answer) : [];
  const table =
    shown.length >= MIN_COMPARED_PHASES
      ? buildComparisonTable(shown, intlLocale(locale), t, (phaseId) => phases.find((phase) => phase.id === phaseId)?.tenure, currencyOnce)
      : null;
  const converted = needsConversion && table !== null && answer?.comparable ? answer : null;
  const unconvertible = needsConversion && answer?.comparable === false ? answer.currencies : null;
  const waiting = needsConversion && state.status === 'loading';
  const threshold = formatPercent(SIGNIFICANT_DIFFERENCE);
  // It opens above the card that was tapped, which on a phone is above the screen: the page travels up to it. Figures still
  // on their way would make it taller under a moving page, which jumps, so it sets off once they are in.
  useEffect(() => {
    if (!justOpened || waiting) return;
    showTitle(title.current, { block: 'start', behavior: prefersReducedMotion() ? 'instant' : 'smooth' });
    onShown?.();
  }, [justOpened, waiting, onShown]);

  const homes = [...entries, ...others];
  const names = new Map(homeNames(homes).map((name, index) => [homes[index].phaseId, name]));
  const offered = entries.length < MAX_COMPARED_PHASES ? [...others].sort((a, b) => a.startDate.localeCompare(b.startDate)) : [];

  return (
    <section className="profile-card phase-comparison" aria-label={t('compare.tableLabel')} aria-busy={waiting}>
      <header className="phase-comparison__header">
        <h2 className="profile-section__title" ref={title} tabIndex={-1}>
          {t('compare.tableTitle', { count: entries.length })}
        </h2>
        <button type="button" className="profile-icon-button" aria-label={t('compare.close')} onClick={onClose}>
          <X size={14} aria-hidden="true" />
        </button>
      </header>

      {table && <p className="phase-comparison__headline">{table.summary}</p>}

      {offered.length > 0 && (
        <div className="phase-comparison__add">
          {offered.map((entry) => (
            <button
              key={entry.phaseId}
              type="button"
              className="profile-toggle-button"
              aria-label={t('compare.add', { home: names.get(entry.phaseId)! })}
              onClick={() => toggle(entry.phaseId)}
            >
              <Plus size={14} aria-hidden="true" /> {names.get(entry.phaseId)}
            </button>
          ))}
        </div>
      )}

      {waiting && !table && !unconvertible && (
        <p className="phase-comparison__hint" role="status">
          {t('compare.comparing')}
        </p>
      )}
      {needsConversion && state.status === 'error' && (
        <p className="form-error-text" role="alert">
          {state.message}
        </p>
      )}
      {unconvertible && <p className="phase-comparison__note">{t('compare.differentCurrencies', { currencies: unconvertible.join(', ') })}</p>}

      {table && currencyOnce && table.rows.length > 0 && <p className="phase-comparison__hint">{t('compare.unit', { currency: table.currency })}</p>}
      {table &&
        (table.rows.length > 0 ? (
          <table className="compare-table" role="table" style={{ ['--compare-columns' as string]: table.columns.length + (table.columns.length === 2 ? 1 : 0) }}>
            <caption className="visually-hidden">{t('compare.caption', { currency: table.currency, threshold })}</caption>
            <thead role="rowgroup">
              <tr role="row">
                <td role="cell" />
                {table.columns.map((column) => (
                  // Named by its home and years alone, so that the remove button is not read out with every cell.
                  <th key={column.phaseId} scope="col" role="columnheader" aria-labelledby={`${headingId}-${column.phaseId}`}>
                    <span id={`${headingId}-${column.phaseId}`}>
                      <span className="compare-table__flag">{column.flag}</span> {column.city} <span className="compare-table__years">{column.years}</span>
                    </span>
                    <button
                      type="button"
                      className="profile-icon-button compare-table__remove"
                      aria-label={t('compare.remove', { home: names.get(column.phaseId)! })}
                      onClick={() => toggle(column.phaseId)}
                    >
                      <CircleMinus size={16} aria-hidden="true" />
                    </button>
                  </th>
                ))}
                {table.columns.length === 2 && (
                  <th scope="col" role="columnheader">
                    {t('compare.difference')}
                  </th>
                )}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {table.rows.map((row) => (
                <tr key={row.key} data-row={row.key} role="row">
                  <th scope="row" role="rowheader">
                    {row.label}
                  </th>
                  {row.cells.map((cell, index) => (
                    <td key={table.columns[index].phaseId} role="cell">
                      <Amount text={cell.text} />
                      {cell.fill !== null && (
                        <span className="phase-bar compare-table__bar" aria-hidden="true">
                          <span className="phase-bar__fill phase-bar__fill--compare" style={{ transform: barSlide(cell.fill) }} />
                        </span>
                      )}
                    </td>
                  ))}
                  {row.difference !== null && (
                    <td role="cell" className={`compare-table__difference${row.direction ? ` compare-table__difference--${row.direction}` : ''}`}>
                      <Amount text={row.difference} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="phase-comparison__note">{t('compare.within', { threshold })}</p>
        ))}
      {table && table.hiddenRows > 0 && table.rows.length > 0 && <p className="phase-comparison__hint">{t('compare.hidden', { count: table.hiddenRows, threshold })}</p>}

      {converted && (
        <p className="phase-comparison__note phase-comparison__conversion">
          {describeConversion(converted.currency, converted.rateSources, t)}
          <span className="rate-badges">
            {converted.rateSources.map((rate) => (
              <span key={rate.currency} className="rate-badge">
                {rate.currency} · {t(RATE_SOURCE_LABELS[rate.source])}
              </span>
            ))}
          </span>
        </p>
      )}
    </section>
  );
}
