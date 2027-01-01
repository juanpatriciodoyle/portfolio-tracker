import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { INSUFFICIENT_CASH, type RecordTransactionRequest, type TickerMatchDto, type TransactionType } from '../contracts';
import { ApiError, apiCommand } from '../lib/apiClient';
import { intlLocale } from '../i18n/locale';
import { currencyExponent, formatMinor } from '../lib/money';
import { correctionOf, type EditableTransaction } from '../lib/transactionRows';
import { normalizeAssetClass, sectorOf } from '../lib/assetClasses';
import { listedSector, regionOf, SECTORS } from '../lib/instrumentFacts';
import CurrencyIcon from './CurrencyIcon';
import MoneyInput from './MoneyInput';
import { useSubmitOnce } from '../hooks/useSubmitOnce';
import OwnedHoldingPicker from './OwnedHoldingPicker';
import DateField from './transactionForm/DateField';
import { latestDay, transactionFieldErrors } from './transactionForm/fieldErrors';
import InstrumentSearch from './transactionForm/InstrumentSearch';
import LockedTransaction from './transactionForm/LockedTransaction';
import PayWithCash from './transactionForm/PayWithCash';
import { AssetFactsFields, FeeField, FoldedDetails, HoldingFacts } from './transactionForm/TradeDetails';
import TypeTabs from './transactionForm/TypeTabs';
import { useInstrumentSearch } from './transactionForm/useInstrumentSearch';
import './transactionForm/transactionForm.css';
import { dataLabel } from '../i18n/dataLabels';
import { useTranslation } from '../i18n/useTranslation';
import { knownServerMessage, serverMessage } from '../lib/serverMessages';
import { checkSaleQuantity, findSellable, formatUnits, type SellablePosition } from '../lib/saleRules';
import { MISSING_HINT, missingFields } from '../lib/transactionReadiness';
import { localDay } from '../lib/localDay';
import { clampDateYear } from '../lib/inputFilters';

/** What a saved transaction was, for whoever wants to name it. */
export interface RecordedTransaction {
  type: TransactionType;
  /** What it was called; null for cash. */
  name: string | null;
}

interface TransactionFormProps {
  /** Saved. A new transaction says what it was; a correction says nothing. */
  onSuccess?: (recorded?: RecordedTransaction) => void;
  /** The short form of a new account, for one kind: no heading or tabs. */
  first?: 'BOUGHT' | 'DEPOSIT';
  /** What the person holds today: the only things that can be sold. */
  positions?: SellablePosition[];
  /** The person's own currency: the icon of the dialog, and the currency every amount is recorded in. */
  currency?: string;
  /** The cash held in `currency`. A purchase can be paid with it only while there is some; left out, none is assumed. */
  cashAvailable?: number;
  /** Correct this transaction instead of logging a new one: what was traded and its kind stay, the rest can change. */
  editing?: EditableTransaction;
  /** The server no longer has the transaction being corrected: whoever lists it should reload. */
  onStale?: () => void;
}

export default function TransactionForm({ onSuccess, first, positions = [], currency: currencyProp = 'EUR', cashAvailable = 0, editing, onStale }: TransactionFormProps) {
  const words = useTranslation();
  const fieldId = useId();
  const { t } = words;
  const isEditing = editing !== undefined;
  const isShort = first !== undefined;
  const currency = editing?.currency ?? currencyProp;
  const [type, setType] = useState<TransactionType>(editing?.type ?? first ?? 'BOUGHT');
  const [symbol, setSymbol] = useState(editing?.symbol ?? '');
  const [name, setName] = useState(editing?.name ?? '');
  const [quantity, setQuantity] = useState(editing ? String(editing.quantity ?? 1) : '1');
  const [amount, setAmount] = useState(editing ? String(editing.amount) : '');
  const [fee, setFee] = useState(editing ? String(editing.fee) : '0');
  /** A purchase can use the cash already held instead of bringing new money. Off unless asked for. */
  const [paidWithCash, setPaidWithCash] = useState(editing?.paidWithCash ?? false);
  const [date, setDate] = useState(() => (editing ? editing.date.slice(0, 10) : localDay(new Date())));
  const [assetClass, setAssetClass] = useState('Stock');
  const [sector, setSector] = useState('Technology');
  /** The region the person chose, or a sale's holding carries; until then it is read from the symbol. */
  const [pickedRegion, setRegion] = useState('');
  /** The less common facts are folded away until asked for, or needed. A correction shows its fee outright. */
  const [showDetails, setShowDetails] = useState(false);

  // A transaction being corrected already has its instrument: nothing is searched.
  const [isCompleted, setIsCompleted] = useState(isEditing);
  const search = useInstrumentSearch(symbol, isCompleted);

  const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const { run, pending: isSubmitting } = useSubmitOnce();
  const [sellingHolding, setSellingHolding] = useState<SellablePosition | null>(null);
  const isSale = type === 'SOLD';
  const isCashOp = type === 'DEPOSIT' || type === 'WITHDRAWAL';
  const region = pickedRegion || (regionOf(symbol, assetClass) ?? '');
  /** Crypto is a class of asset, not an industry: it has no sector to pick. */
  const hasSector = assetClass !== 'Crypto';
  const sectorToSend = !hasSector ? undefined : isSale ? sector || undefined : sector || SECTORS[0];
  const saleCheck = isSale && sellingHolding ? checkSaleQuantity(quantity, sellingHolding.quantity, t) : null;

  // Only what differs from the transaction as it was is sent; with nothing different there is nothing to save.
  const correction = editing ? correctionOf(editing, { quantity, amount, fee, date, paidWithCash }) : null;
  const hasChanges = correction !== null && Object.keys(correction).length > 0;

  /** The form can be saved only once it is complete, whatever the kind. */
  const missing = missingFields({ type, symbol, quantity, amount, fee, date, region, selling: sellingHolding, correcting: isEditing });
  /** What is written but the server would refuse, said under its field. */
  const fieldErrors = transactionFieldErrors({ type, quantity, amount, fee, date, latest: latestDay(new Date()), editing });
  const cannotSave = isSubmitting || missing.length > 0 || Object.keys(fieldErrors).length > 0 || (isEditing && !hasChanges);
  const invalidProps = (field: keyof typeof fieldErrors) =>
    fieldErrors[field] ? { 'aria-invalid': true, 'aria-describedby': `${fieldId}-${field}-error` } : {};
  const fieldError = (field: keyof typeof fieldErrors) =>
    fieldErrors[field] && (
      <p role="alert" className="tx-sale-error" id={`${fieldId}-${field}-error`}>
        {t(fieldErrors[field])}
      </p>
    );
  /** The next thing the button waits for. With nothing to sell there is nothing to ask for: the form says that itself. */
  const nothingToSell = !isEditing && isSale && findSellable(positions, '').length === 0;
  const hint = missing.length > 0 && !nothingToSell && status?.type !== 'success' ? t(MISSING_HINT[missing[0]]) : null;
  // The region is folded away: the moment it is the only thing missing, it comes into view.
  const onlyRegionMissing = missing.join() === 'region';
  const [askedForRegion, setAskedForRegion] = useState(false);
  if (onlyRegionMissing !== askedForRegion) {
    setAskedForRegion(onlyRegionMissing);
    if (onlyRegionMissing) setShowDetails(true);
  }

  /** Paying with cash is offered while there is cash to pay with; a purchase already paid that way can always be switched back. */
  const offersCash = type === 'BOUGHT' && (cashAvailable > 0.005 || paidWithCash);

  const chooseTransactionType = (next: typeof type) => {
    setType(next);
    setShowDetails(false);
    search.clear();
    // A sale starts from what is owned; a purchase from a search. Nothing carries over between them.
    setSymbol('');
    setName('');
    setIsCompleted(false);
    setSellingHolding(null);
    setPaidWithCash(false);
    setRegion('');
    setQuantity(next === 'SOLD' ? '' : '1');
  };

  const selectHolding = (holding: SellablePosition) => {
    setSellingHolding(holding);
    setSymbol(holding.symbol);
    setName(holding.name);
    setAssetClass(normalizeAssetClass(holding.assetClass));
    setSector(sectorOf(holding.sector));
    setRegion(holding.region);
    setQuantity('');
  };

  const handleSelectSearchResult = (item: TickerMatchDto) => {
    setSymbol(item.symbol);
    setName(item.name);
    if (item.assetClass) setAssetClass(normalizeAssetClass(item.assetClass));
    // Crypto is a class of asset, not an industry: a result that names it as its sector leaves the sector empty.
    if (item.sector) setSector(listedSector(item.sector));
    // Nothing is saved without a region, so the folded details open when the pick does not say where it is.
    if (!regionOf(item.symbol, item.assetClass ? normalizeAssetClass(item.assetClass) : assetClass)) setShowDetails(true);
    setRegion('');
    setIsCompleted(true);
    search.clear();
  };

  const typeSymbol = (text: string) => {
    setSymbol(text);
    setRegion('');
    setIsCompleted(false);
    if (text.trim().length < 3) search.clear();
  };

  const submitCorrection = async () => {
    if (!editing) return;
    await run(async () => {
      try {
        await apiCommand(`/api/transactions/${encodeURIComponent(editing.id)}`, { method: 'PATCH', body: correction });
        onSuccess?.();
      } catch (error) {
        if (!(error instanceof ApiError)) {
          setStatus({ type: 'error', message: t('history.changeNetwork') });
        } else if (error.status === 404) {
          setStatus({ type: 'error', message: t('history.gone') });
          onStale?.();
        } else {
          setStatus({ type: 'error', message: knownServerMessage(error.body, t, words.locale) ?? serverMessage(error.body, words, 'history.changeFailed') });
        }
      }
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (cannotSave) return;
    setStatus(null);
    if (isEditing) return submitCorrection();

    await run(async () => {
      const recorded: RecordTransactionRequest = {
        type,
        symbol: isCashOp ? 'CASH' : symbol.toUpperCase(),
        name: name || (isCashOp ? 'Cash Operation' : symbol.toUpperCase()),
        quantity: isCashOp ? 1.0 : parseFloat(quantity || '1'),
        amount: parseFloat(amount),
        fee: parseFloat(fee || '0'),
        date: date ? new Date(date).toISOString() : new Date().toISOString(),
        assetClass: isCashOp ? 'Cash' : assetClass,
        sector: isCashOp ? 'Financials' : sectorToSend,
        region: isCashOp ? 'Global' : region,
        currency: currency as RecordTransactionRequest['currency'],
        paidWithCash: type === 'BOUGHT' && paidWithCash,
      };
      try {
        await apiCommand('/api/transactions', { method: 'POST', body: recorded });
        setStatus({
          type: 'success',
          message: t('tx.recorded'),
        });
        setSymbol('');
        search.clear();
        setName('');
        setQuantity(isSale ? '' : '1');
        setSellingHolding(null);
        setRegion('');
        setAmount('');
        setFee('0');
        setPaidWithCash(false);
        onSuccess?.({ type, name: isCashOp ? null : name || symbol.toUpperCase() });
      } catch (error) {
        if (!(error instanceof ApiError)) {
          setStatus({ type: 'error', message: t('tx.notRecordedNetwork') });
          return;
        }
        // Our own sentence for a cash purchase that cannot be paid with cash: it says what to do instead, in any language.
        const notEnoughCash = (error.body as { code?: unknown } | null)?.code === INSUFFICIENT_CASH ? knownServerMessage(error.body, t, words.locale) : null;
        setStatus({ type: 'error', message: notEnoughCash ?? serverMessage(error.body, words, 'tx.notRecorded') });
      }
    });
  };

  const feeField = (
    <FeeField fieldId={fieldId} type={type} currency={currency} value={fee} onChange={setFee} error={fieldErrors.fee && t(fieldErrors.fee)} />
  );

  // The folded line says what will be recorded, so nothing is saved unseen: the asset's facts once one is named, and a fee.
  const named = !isCashOp && (isSale ? sellingHolding !== null : symbol.trim() !== '');
  const shownSector = isSale ? sector : hasSector ? sector || SECTORS[0] : '';
  const factsSummary = [
    ...(named ? [dataLabel(t, 'assetClass', assetClass), shownSector && dataLabel(t, 'sector', shownSector), region && dataLabel(t, 'region', region)] : []),
    Number(fee) > 0 && t('tx.feeSummary', { amount: formatMinor(Math.round(Number(fee) * 10 ** currencyExponent(currency)), currency, intlLocale(words.locale)) }),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <div className="tx-form">
      {!isShort && (
      <h2 className="tx-title">
        <div className="tx-title__icon">
          <CurrencyIcon currency={currency} size={20} />
        </div>
        {isEditing ? t('tx.editTitle') : t('header.logTransaction')}
      </h2>
      )}
      <p className="tx-note">{t('tx.note')}</p>

      <form onSubmit={handleSubmit} className="tx-body">
        {editing && <LockedTransaction editing={editing} type={type} />}

        {!isEditing && !isShort && <TypeTabs fieldId={fieldId} type={type} onChoose={chooseTransactionType} />}

        {/* Everything that changes with the kind comes in together */}
        <div key={type} className="tx-fields">
          {!isCashOp ? (
            <>
              {isEditing ? null : isSale ? (
                <OwnedHoldingPicker positions={positions} selected={sellingHolding} onSelect={selectHolding} />
              ) : (
                <InstrumentSearch
                  fieldId={fieldId}
                  symbol={symbol}
                  autoFocus={isShort}
                  search={search}
                  onType={typeSymbol}
                  onPick={handleSelectSearchResult}
                />
              )}

              {/* Quantity Field (Decimal / Float) */}
              <div className="tx-pair">
                <div>
                  <label htmlFor={`${fieldId}-qty`} className="tx-label">
                    {t('tx.quantity')}
                  </label>
                  <input id={`${fieldId}-qty`}
                    type="number"
                    step="any"
                    placeholder={t('tx.quantityPlaceholder')}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    required
                    {...(saleCheck ? { 'aria-invalid': !saleCheck.ok && quantity !== '', 'aria-describedby': !saleCheck.ok && quantity !== '' ? `${fieldId}-quantity-error` : undefined } : invalidProps('quantity'))}
                    className="tx-input"
                  />
                  {isSale && sellingHolding && (
                    <div className="tx-available">
                      <span>{t('tx.available', { units: formatUnits(sellingHolding.quantity) })}</span>
                      <button
                        type="button"
                        className="tx-max"
                        onClick={() => setQuantity(formatUnits(sellingHolding.quantity))}
                      >
                        {t('tx.max')}
                      </button>
                    </div>
                  )}
                  {saleCheck && !saleCheck.ok && quantity !== '' && (
                    <p role="alert" className="tx-sale-error" id={`${fieldId}-quantity-error`}>
                      {saleCheck.message}
                    </p>
                  )}
                  {!saleCheck && fieldError('quantity')}
                </div>

                <div>
                  <label htmlFor={`${fieldId}-amount`} className="tx-label">
                    {type === 'BOUGHT' ? t(isShort && currency === 'EUR' ? 'tx.totalPaidEur' : 'tx.totalInvested') : t('tx.totalReceived')}
                  </label>
                  <MoneyInput
                    id={`${fieldId}-amount`}
                    currency={currency}
                    placeholder={t('tx.amountPlaceholder')}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                    {...invalidProps('amount')}
                  />
                  {fieldError('amount')}
                </div>
              </div>

            </>
          ) : (
            <div>
              <label htmlFor={`${fieldId}-cash`} className="tx-label">
                {t(isShort && currency === 'EUR' ? 'tx.amountEur' : type === 'DEPOSIT' ? 'tx.amountDeposited' : 'tx.amountWithdrawn')}
              </label>
              <MoneyInput
                id={`${fieldId}-cash`}
                autoFocus={isShort}
                currency={currency}
                placeholder={t('tx.cashPlaceholder')}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                {...invalidProps('amount')}
              />
              {fieldError('amount')}
            </div>
          )}

          {/* Date Field Moved Above Broker Fee */}
          <DateField fieldId={fieldId} value={date} onChange={(day) => setDate(clampDateYear(day))} error={fieldErrors.date && t(fieldErrors.date)} />

          {/* A purchase brings new money unless it is paid with cash already held */}
          {offersCash && <PayWithCash checked={paidWithCash} onChange={setPaidWithCash} cashAvailable={cashAvailable} currency={currency} />}

          {isEditing ? (
            feeField
          ) : (
            <FoldedDetails open={showDetails || fieldErrors.fee !== undefined} onToggle={() => setShowDetails((open) => !open)} summary={factsSummary}>
              {!isCashOp &&
                (isSale ? (
                  sellingHolding && <HoldingFacts assetClass={assetClass} sector={sector} region={region} />
                ) : (
                  <AssetFactsFields
                    fieldId={fieldId}
                    assetClass={assetClass}
                    sector={sector}
                    region={region}
                    hasSector={hasSector}
                    onAssetClass={setAssetClass}
                    onSector={setSector}
                    onRegion={setRegion}
                  />
                ))}
              {feeField}
            </FoldedDetails>
          )}
        </div>

        <div className="tx-footer">
          {status && (
            <div className={`tx-status tx-status--${status.type}`} role={status.type === 'error' ? 'alert' : undefined}>
              {status.message}
            </div>
          )}

          {/* Always here, so that a screen reader says each new line; empty, it takes no room. */}
          <p className="tx-footer__hint" id={`${fieldId}-hint`} role="status">
            {hint}
          </p>

          {/* Primary Blue Confirm Button */}
          <button
            type="submit"
            className="tx-submit"
            // Not `disabled`: the button stays in reach, and pressing it or Enter lets the browser go to what is empty.
            aria-disabled={cannotSave || undefined}
            aria-busy={isSubmitting}
            aria-describedby={hint ? `${fieldId}-hint` : undefined}
          >
            {isSubmitting ? t('tx.saving') : t(isEditing ? 'tx.saveChanges' : 'tx.confirm')}
          </button>
        </div>
      </form>
    </div>
  );
}
