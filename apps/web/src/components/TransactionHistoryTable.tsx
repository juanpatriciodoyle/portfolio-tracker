import { AnimatePresence } from 'motion/react';
import { useCallback, useState, useEffect, useRef } from 'react';
import { transactionPageResponse, type TransactionPageResponse, type TransactionType } from '../contracts';
import { apiRequest } from '../lib/apiClient';
import { useTranslation } from '../i18n/useTranslation';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { HISTORY_CARDS_QUERY } from '../lib/breakpoints';
import { cashHeldIn, type EditableTransaction } from '../lib/transactionRows';
import Modal from './Modal';
import TransactionForm from './TransactionForm';
import HistoryCards from './history/HistoryCards';
import HistoryRows from './history/HistoryRows';
import HistoryToolbar from './history/HistoryToolbar';
import './history/history.css';

const PAGE_SIZE = 5;
/** The search waits for this long a pause in typing before asking the server. */
const SEARCH_PAUSE_MS = 300;

interface TransactionHistoryTableProps {
  userId?: string;
  /** What is held in cash, by currency: a purchase being corrected can be paid with it. */
  cashBalances?: readonly { currency: string; balance: number }[];
  /** A transaction was corrected or removed: the figures of the home screen moved. */
  onChanged?: () => void;
}

export default function TransactionHistoryTable({ userId, cashBalances, onChanged }: TransactionHistoryTableProps) {
  const { t } = useTranslation();
  /** The last page the server answered. It stays on screen while the next one is on its way. */
  const [shown, setShown] = useState<TransactionPageResponse | null>(null);
  const [loading, setLoading] = useState(true);
  /** What is in the search box, and what has been searched for: they meet after a pause in typing. */
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState<TransactionType | 'ALL'>('ALL');
  /** The page asked for, from 0. */
  const [pageIndex, setPageIndex] = useState(0);
  const asCards = useMediaQuery(HISTORY_CARDS_QUERY);
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState<EditableTransaction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  // A row that disappears takes the focus with it: the heading keeps the keyboard where the history is.
  const afterChange = (message: string) => {
    setNotice(message);
    reload();
    heading.current?.focus();
  };
  const deleted = () => {
    afterChange(t('history.deleted'));
    onChanged?.();
  };
  const stale = () => afterChange(t('history.gone'));
  const corrected = () => {
    setEditing(null);
    afterChange(t('history.updated'));
    onChanged?.();
  };

  useEffect(() => {
    const next = search.trim();
    if (next === query) return;
    const timer = setTimeout(() => {
      setQuery(next);
      setPageIndex(0);
    }, SEARCH_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [search, query]);

  useEffect(() => {
    // An answer that arrives after something newer was asked for is ignored.
    let cancelled = false;
    const params = new URLSearchParams({ page: String(pageIndex + 1), pageSize: String(PAGE_SIZE) });
    if (filterType !== 'ALL') params.set('type', filterType);
    if (query !== '') params.set('q', query);
    void (async () => {
      try {
        const answer = await apiRequest(`/api/transactions?${params.toString()}`, transactionPageResponse);
        // A page past the end (its last row was removed) is answered with the last one, and `page` says which.
        if (!cancelled) setShown(answer);
      } catch {
        // The table stays as it was.
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, reloadKey, pageIndex, filterType, query]);

  const items = shown?.items ?? [];
  const total = shown?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const shownPage = shown?.page ?? 1;
  /** Asks again even when that page was the last one asked for and did not arrive. `page` counts from 0. */
  const goTo = (page: number) => {
    setPageIndex(page);
    reload();
  };
  /** Which rows are shown, and in what order: rows are measured (and travel) only when this changes. */
  const order = items.map((tx) => tx.id).join(' ');
  const rows = { items, order, onEdit: setEditing, onDeleted: deleted, onStale: stale };

  return (
    <div className="home-section history">
      <div className="history-header">
        <div>
          <h2 ref={heading} tabIndex={-1} className="dashboard-panel-title history-title">
            {t('history.title')}
          </h2>
          <p className="history-subtitle">{t('history.subtitle')}</p>
        </div>

        <HistoryToolbar
          search={search}
          onSearch={setSearch}
          filter={filterType}
          onFilter={(value) => {
            setFilterType(value);
            setPageIndex(0);
          }}
        />
      </div>

      <p role="status" className="history-notice">
        {notice}
      </p>

      {loading ? (
        <div className="history-loading">{t('history.loading')}</div>
      ) : total === 0 && (query !== '' || filterType !== 'ALL') ? (
        <div className="history-empty">{t('history.noMatches')}</div>
      ) : total === 0 ? (
        <div className="history-empty">
          {t('history.emptyBefore')}
          <strong>{t('header.logTransaction')}</strong>
          {t('history.emptyAfter')}
        </div>
      ) : asCards ? (
        <HistoryCards {...rows} />
      ) : (
        <HistoryRows {...rows} />
      )}

      {!loading && pageCount > 1 && (
        <nav aria-label={t('history.pages')} className="history-pager">
          <button type="button" className="dashboard-flat-button" disabled={shownPage <= 1} onClick={() => goTo(shownPage - 2)}>
            {t('history.previous')}
          </button>
          <span className="history-pager__status">
            {t('history.pageOf', { page: shownPage, total: pageCount })}
          </span>
          <button type="button" className="dashboard-flat-button" disabled={shownPage >= pageCount} onClick={() => goTo(shownPage)}>
            {t('history.next')}
          </button>
        </nav>
      )}

      <AnimatePresence>
        {editing && (
          <Modal key="edit" label={t('tx.editTitle')} steady onClose={() => setEditing(null)}>
            <TransactionForm
              editing={editing}
              currency={editing.currency || 'EUR'}
              cashAvailable={cashHeldIn(cashBalances, editing.currency || 'EUR') + (editing.paidWithCash ? editing.amount + editing.fee : 0)}
              onSuccess={corrected}
              onStale={reload}
            />
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
