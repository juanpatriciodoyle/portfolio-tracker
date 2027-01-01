import { useId, useState } from 'react';
import { Search } from 'lucide-react';
import { useTranslation } from '../i18n/useTranslation';
import { findSellable, formatUnits, type SellablePosition } from '../lib/saleRules';

interface OwnedHoldingPickerProps {
  positions: readonly SellablePosition[];
  selected: SellablePosition | null;
  onSelect: (position: SellablePosition) => void;
}

/** A searchable list of what the person owns. Nothing else can be typed in: you can only sell what you hold. */
export default function OwnedHoldingPicker({ positions, selected, onSelect }: OwnedHoldingPickerProps) {
  const { t } = useTranslation();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);

  const matches = findSellable(positions, query);
  const label = (p: SellablePosition) => `${p.symbol} · ${p.name} (${t('tx.available', { units: formatUnits(p.quantity) })})`;

  const choose = (position: SellablePosition) => {
    onSelect(position);
    setQuery('');
    setOpen(false);
  };

  if (findSellable(positions, '').length === 0) {
    return (
      <p role="status" className="tx-input tx-input--none">
        {t('picker.none')}
      </p>
    );
  }

  return (
    <div className="tx-search">
      <label htmlFor={`${listId}-input`} className="tx-label tx-label--icon">
        <Search size={14} /> {t('picker.question')}
      </label>
      <input
        id={`${listId}-input`}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        type="text"
        placeholder={t('picker.placeholder')}
        value={open ? query : selected ? label(selected) : query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setHighlighted(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
            setHighlighted((i) => Math.min(i + 1, Math.max(matches.length - 1, 0)));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHighlighted((i) => Math.max(i - 1, 0));
          } else if (e.key === 'Enter' && open && matches[highlighted]) {
            e.preventDefault();
            choose(matches[highlighted]);
          } else if (e.key === 'Escape' && open) {
            // The list closes first; the dialog only closes on the next press.
            e.preventDefault();
            setOpen(false);
          }
        }}
        onBlur={() => setOpen(false)}
        className="tx-input"
      />
      {open && (
        <ul id={listId} role="listbox" className="tx-suggestions">
          {matches.length === 0 && <li className="tx-suggestion tx-suggestion--empty">{t('picker.noMatch')}</li>}
          {matches.map((p, index) => (
            <li
              key={p.symbol}
              role="option"
              aria-selected={selected?.symbol === p.symbol}
              // mousedown, not click: the input's blur would close the list before a click lands.
              onMouseDown={(e) => {
                e.preventDefault();
                choose(p);
              }}
              onMouseEnter={() => setHighlighted(index)}
              className={index === highlighted ? 'tx-suggestion is-active' : 'tx-suggestion'}
            >
              <span className="tx-suggestion__symbol">{p.symbol}</span>
              <span className="tx-suggestion__name">{p.name}</span>
              <span className="tx-suggestion__units">{t('tx.available', { units: formatUnits(p.quantity) })}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
