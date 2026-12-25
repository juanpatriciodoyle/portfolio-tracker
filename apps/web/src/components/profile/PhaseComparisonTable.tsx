import { intlLocale } from '../../i18n/locale';
import { useTranslation } from '../../i18n/useTranslation';
import { X } from 'lucide-react';
import type { LivingPhaseDto, TimelineEntryDto } from '../../contracts';
import { buildComparisonTable, SIGNIFICANT_DIFFERENCE } from './comparisonTable';
import { formatPercent } from '../../lib/money';

interface PhaseComparisonTableProps {
  entries: readonly TimelineEntryDto[];
  /** Whether rent is owed at all in each home, so an owned one says so. */
  phases?: readonly LivingPhaseDto[];
  onClose: () => void;
}

/** Two to four homes as columns. Only what differs by more than a few percent is listed. */
export default function PhaseComparisonTable({ entries, phases = [], onClose }: PhaseComparisonTableProps) {
  const { t, locale } = useTranslation();
  const table = buildComparisonTable(entries, intlLocale(locale), t, (phaseId) => phases.find((phase) => phase.id === phaseId)?.tenure);
  const threshold = formatPercent(SIGNIFICANT_DIFFERENCE);

  return (
    <section className="profile-card phase-comparison" aria-label={t('compare.tableLabel')}>
      <header className="phase-comparison__header">
        <h2 className="profile-section__title">{t('compare.tableTitle', { count: entries.length })}</h2>
        <button type="button" className="profile-icon-button" aria-label={t('compare.close')} onClick={onClose}>
          <X size={14} aria-hidden="true" />
        </button>
      </header>

      {table.kind === 'mixed-currencies' && (
        <p className="phase-comparison__note">
          {t('compare.mixed', { currencies: table.currencies.join(', ') })}
        </p>
      )}

      {table.kind === 'table' && (
        <>
          <p className="phase-comparison__headline">{table.summary}</p>
          {table.rows.length > 0 ? (
            <table className="compare-table" role="table" style={{ ['--compare-columns' as string]: table.columns.length + (table.columns.length === 2 ? 1 : 0) }}>
              <caption className="visually-hidden">{t('compare.caption', { currency: table.currency, threshold })}</caption>
              <thead role="rowgroup">
                <tr role="row">
                  <td role="cell" />
                  {table.columns.map((column) => (
                    <th key={column.phaseId} scope="col" role="columnheader">
                      {column.title}
                    </th>
                  ))}
                  {table.columns.length === 2 && <th scope="col" role="columnheader">{t('compare.difference')}</th>}
                </tr>
              </thead>
              <tbody role="rowgroup">
                {table.rows.map((row) => (
                  <tr key={row.key} data-row={row.key} role="row">
                    <th scope="row" role="rowheader">{row.label}</th>
                    {row.cells.map((cell, index) => (
                      <td key={table.columns[index].phaseId} role="cell">{cell}</td>
                    ))}
                    {row.difference !== null && <td role="cell" className="compare-table__difference">{row.difference}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="phase-comparison__note">{t('compare.within', { threshold })}</p>
          )}
          {table.hiddenRows > 0 && table.rows.length > 0 && (
            <p className="phase-comparison__hint">
              {t('compare.hidden', { count: table.hiddenRows, threshold })}
            </p>
          )}
        </>
      )}
    </section>
  );
}
