import type { KeyboardEvent } from 'react';
import { Search } from 'lucide-react';
import { dataLabel } from '../../i18n/dataLabels';
import { useTranslation } from '../../i18n/useTranslation';
import type { TickerMatchDto } from '../../contracts';
import type { useInstrumentSearch } from './useInstrumentSearch';

interface InstrumentSearchProps {
  fieldId: string;
  symbol: string;
  autoFocus: boolean;
  search: ReturnType<typeof useInstrumentSearch>;
  onType: (text: string) => void;
  onPick: (item: TickerMatchDto) => void;
}

/** The symbol of what was bought, with suggestions from the market. It can also be typed by hand. */
export default function InstrumentSearch({ fieldId, symbol, autoFocus, search, onType, onPick }: InstrumentSearchProps) {
  const { t } = useTranslation();
  const { results, highlighted, setHighlighted, isOpen } = search;

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || results.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlighted((prev) => (prev < results.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlighted((prev) => (prev > 0 ? prev - 1 : results.length - 1));
    } else if (e.key === 'Enter') {
      if (highlighted >= 0 && highlighted < results.length) {
        e.preventDefault();
        onPick(results[highlighted]);
      }
    } else if (e.key === 'Escape') {
      // Escape closes the list first; the dialog only closes on the next press.
      e.preventDefault();
      search.close();
    }
  };

  return (
    <div className="tx-search">
      <label htmlFor={`${fieldId}-symbol`} className="tx-label tx-label--split">
        <span className="tx-label__words">
          <Search size={14} aria-hidden="true" /> {t('tx.instrument')}
        </span>
        {search.isSearching && <span className="tx-searching">{t('tx.searching')}</span>}
      </label>
      <input
        id={`${fieldId}-symbol`}
        type="text"
        placeholder={t('tx.tickerPlaceholder')}
        value={symbol}
        onChange={(e) => onType(e.target.value)}
        onKeyDown={handleKeyDown}
        required
        maxLength={40}
        autoFocus={autoFocus}
        className="tx-input"
      />

      {/* Autocomplete Dropdown List */}
      {isOpen && (
        <div className="tx-suggestions">
          {results.map((item, idx) => (
            <div
              key={item.symbol}
              onClick={() => onPick(item)}
              onMouseEnter={() => setHighlighted(idx)}
              className={`tx-suggestion tx-suggestion--found${idx === highlighted ? ' is-active' : ''}`}
            >
              <div>
                <span className="tx-suggestion__symbol tx-suggestion__symbol--heading">{item.symbol}</span>
                <span className="tx-suggestion__name tx-suggestion__name--muted">{item.name}</span>
              </div>
              <span className="tx-suggestion__class">{dataLabel(t, 'assetClass', item.assetClass)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
