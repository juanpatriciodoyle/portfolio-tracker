import { Filter, Search } from 'lucide-react';
import type { TransactionType } from '../../contracts';
import { useTranslation } from '../../i18n/useTranslation';

interface HistoryToolbarProps {
  search: string;
  onSearch: (value: string) => void;
  filter: TransactionType | 'ALL';
  onFilter: (value: TransactionType | 'ALL') => void;
}

/** The search box and the kind filter above the history. */
export default function HistoryToolbar({ search, onSearch, filter, onFilter }: HistoryToolbarProps) {
  const { t } = useTranslation();
  return (
    <div className="history-tools">
      {/* Search Bar: a row to itself on a phone, so its placeholder is not cut */}
      <div className="history-tool history-tool--search">
        <Search size={15} color="var(--text-secondary)" className="history-tool__icon" />
        <input
          type="text"
          // The longest search the server takes.
          maxLength={64}
          className="history-search"
          aria-label={t('history.searchPlaceholder')}
          placeholder={t('history.searchPlaceholder')}
          value={search}
          onChange={(e) => onSearch(e.target.value)}
        />
      </div>

      {/* Filter Dropdown */}
      <div className="history-tool">
        <Filter size={14} color="var(--text-secondary)" className="history-tool__icon" />
        <select className="history-filter" aria-label={t('history.filter.label')} value={filter} onChange={(e) => onFilter(e.target.value as TransactionType | 'ALL')}>
          <option value="ALL">{t('history.filter.all')}</option>
          <option value="BOUGHT">{t('history.filter.bought')}</option>
          <option value="SOLD">{t('history.filter.sold')}</option>
          <option value="DEPOSIT">{t('history.filter.deposits')}</option>
          <option value="WITHDRAWAL">{t('history.filter.withdrawals')}</option>
        </select>
      </div>
    </div>
  );
}
