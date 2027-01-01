import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import MoneyInput from '../MoneyInput';
import { dataLabel } from '../../i18n/dataLabels';
import { useTranslation } from '../../i18n/useTranslation';
import { ASSET_CLASSES } from '../../lib/assetClasses';
import { REGIONS, SECTORS } from '../../lib/instrumentFacts';
import type { RecordedTransaction } from '../TransactionForm';

const FEE_HINTS = {
  BOUGHT: 'tx.feeHint.bought',
  SOLD: 'tx.feeHint.sold',
  DEPOSIT: 'tx.feeHint.deposit',
  WITHDRAWAL: 'tx.feeHint.withdraw',
} as const;

interface AssetFactsFieldsProps {
  fieldId: string;
  assetClass: string;
  sector: string;
  region: string;
  hasSector: boolean;
  onAssetClass: (value: string) => void;
  onSector: (value: string) => void;
  onRegion: (value: string) => void;
}

/** Class, sector and region: what a pick from the search fills in by itself. */
export function AssetFactsFields({ fieldId, assetClass, sector, region, hasSector, onAssetClass, onSector, onRegion }: AssetFactsFieldsProps) {
  const { t } = useTranslation();
  return (
    <>
      <div className={hasSector ? 'tx-pair' : 'tx-pair tx-pair--single'}>
        <div>
          <label htmlFor={`${fieldId}-class`} className="tx-label">
            {t('tx.assetClass')}
          </label>
          <select id={`${fieldId}-class`} value={assetClass} onChange={(e) => onAssetClass(e.target.value)} className="tx-input">
            {ASSET_CLASSES.map((option) => (
              <option key={option} value={option}>
                {dataLabel(t, 'assetClass', option)}
              </option>
            ))}
          </select>
        </div>

        {hasSector && (
          <div>
            <label htmlFor={`${fieldId}-sector`} className="tx-label">
              {t('tx.sector')}
            </label>
            <select id={`${fieldId}-sector`} value={sector || SECTORS[0]} onChange={(e) => onSector(e.target.value)} className="tx-input">
              {SECTORS.map((option) => (
                <option key={option} value={option}>
                  {dataLabel(t, 'sector', option)}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div>
        <label htmlFor={`${fieldId}-region`} className="tx-label">
          {t('tx.region')}
        </label>
        <select id={`${fieldId}-region`} value={region} onChange={(e) => onRegion(e.target.value)} required className="tx-input">
          <option value="" disabled>
            {t('tx.pickRegion')}
          </option>
          {REGIONS.map((option) => (
            <option key={option} value={option}>
              {dataLabel(t, 'region', option)}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}

/** What is being sold is already decided by the pick: its facts are shown, never asked again. */
export function HoldingFacts({ assetClass, sector, region }: { assetClass: string; sector: string; region: string }) {
  const { t } = useTranslation();
  return (
    <dl className="tx-locked" aria-label={t('tx.aboutHolding')}>
      <div>
        <dt>{t('tx.assetClass')}</dt>
        <dd>{dataLabel(t, 'assetClass', assetClass)}</dd>
      </div>
      {sector && (
        <div>
          <dt>{t('tx.sector')}</dt>
          <dd>{dataLabel(t, 'sector', sector)}</dd>
        </div>
      )}
      <div>
        <dt>{t('tx.region')}</dt>
        <dd>{dataLabel(t, 'region', region)}</dd>
      </div>
    </dl>
  );
}

interface FeeFieldProps {
  fieldId: string;
  type: RecordedTransaction['type'];
  currency: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

export function FeeField({ fieldId, type, currency, value, onChange, error }: FeeFieldProps) {
  const { t } = useTranslation();
  return (
    <div>
      <label htmlFor={`${fieldId}-fee`} className="tx-label">
        {t('tx.fee')}
      </label>
      <MoneyInput id={`${fieldId}-fee`} currency={currency} min="0" placeholder={t('tx.feePlaceholder')} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? `${fieldId}-fee-error ${fieldId}-fee-hint` : `${fieldId}-fee-hint`} />
      {error && (
        <p role="alert" className="tx-sale-error" id={`${fieldId}-fee-error`}>
          {error}
        </p>
      )}
      <p id={`${fieldId}-fee-hint`} className="tx-fee-hint">
        {t(FEE_HINTS[type])}
      </p>
    </div>
  );
}

/** The less common facts, folded behind a line that says what will be recorded. */
export function FoldedDetails({ open, onToggle, summary, children }: { open: boolean; onToggle: () => void; summary: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="tx-details">
      <button type="button" className="tx-details__toggle" aria-expanded={open} onClick={onToggle}>
        <ChevronDown size={16} aria-hidden="true" />
        <span>{t('tx.details')}</span>
        {!open && summary !== '' && <span className="tx-details__summary">{summary}</span>}
      </button>
      {open && <div className="tx-details__body">{children}</div>}
    </div>
  );
}
