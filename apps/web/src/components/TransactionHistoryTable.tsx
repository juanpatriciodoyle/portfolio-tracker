import { AnimatePresence } from 'motion/react';
import { useCallback, useState, useEffect, useRef } from 'react';
import { authorizedFetch } from '../lib/authorizedFetch';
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
import { paginate } from '../lib/pagination';

const PAGE_SIZE = 5;

export interface TransactionLog {
  id: string;
  type: 'BOUGHT' | 'SOLD' | 'DEPOSIT' | 'WITHDRAWAL';
  symbol: string;
  name?: string;
  assetClass: string;
  region: string;
  sector: string;
  /** Units bought or sold; a deposit or withdrawal has one. */
  quantity?: number;
  amount: number;
  fee: number;
  totalAmount: number;
  currency: string;
  date: string;
  /** A buy that drew on the cash the person holds instead of bringing new money. */
  paidWithCash?: boolean;
}

interface TransactionHistoryTableProps {
  userId?: string;
  /** What is held in cash, by currency: a purchase being corrected can be paid with it. */
  cashBalances?: readonly { currency: string; balance: number }[];
  /** A transaction was corrected or removed: the figures of the home screen moved. */
  onChanged?: () => void;
}

export default function TransactionHistoryTable({ userId, cashBalances, onChanged }: TransactionHistoryTableProps) {
  const { t } = useTranslation();
  const [transactions, setTransactions] = useState<TransactionLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<string>('ALL');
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
    let cancelled = false;
    void (async () => {
      try {
        const res = await authorizedFetch('/api/transactions');
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) setTransactions(data);
        }
      } catch {
        // The table stays as it was.
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, reloadKey]);

  const filtered = [...transactions]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .filter((tx) => {
    const matchesSearch =
      tx.symbol.toLowerCase().includes(search.toLowerCase()) ||
      tx.region.toLowerCase().includes(search.toLowerCase()) ||
      tx.sector.toLowerCase().includes(search.toLowerCase());
    const matchesType = filterType === 'ALL' || tx.type === filterType;
    return matchesSearch && matchesType;
  });
  const page = paginate(filtered, pageIndex, PAGE_SIZE);
  /** Which rows are shown, and in what order: rows are measured (and travel) only when this changes. */
  const order = page.items.map((tx) => tx.id).join(' ');
  const rows = { items: page.items, order, onEdit: setEditing, onDeleted: deleted, onStale: stale };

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
          onSearch={(value) => {
            setSearch(value);
            setPageIndex(0);
          }}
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
      ) : filtered.length === 0 ? (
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

      {!loading && page.pageCount > 1 && (
        <nav aria-label={t('history.pages')} className="history-pager">
          <button type="button" className="dashboard-flat-button" disabled={!page.hasPrevious} onClick={() => setPageIndex(page.page - 1)}>
            {t('history.previous')}
          </button>
          <span className="history-pager__status">
            {t('history.pageOf', { page: page.page + 1, total: page.pageCount })}
          </span>
          <button type="button" className="dashboard-flat-button" disabled={!page.hasNext} onClick={() => setPageIndex(page.page + 1)}>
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
