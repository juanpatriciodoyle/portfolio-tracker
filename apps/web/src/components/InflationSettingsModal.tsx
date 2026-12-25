import { useState } from 'react';
import { Percent, Globe, Check, RefreshCw } from 'lucide-react';
import { authorizedFetch } from '../lib/authorizedFetch';
import { useSubmitOnce } from '../hooks/useSubmitOnce';
import { dataLabel } from '../i18n/dataLabels';
import { useTranslation } from '../i18n/useTranslation';
import { formatUpTo } from '../lib/money';
import Modal from './Modal';

interface InflationSettingsModalProps {
  currentCountry: string;
  currentRate: number;
  onClose: () => void;
  onUpdate: (country: string, rate: number) => void;
}

const COUNTRY_INFLATION_PRESETS: Record<string, number> = {
  'Spain': 2.8,
  'Germany / Eurozone': 2.6,
  'United Kingdom': 2.3,
  'United States': 3.1,
  'Argentina': 250.0,
  'Brazil': 4.2,
  'Japan': 2.8,
};

export default function InflationSettingsModal({
  currentCountry,
  currentRate,
  onClose,
  onUpdate,
}: InflationSettingsModalProps) {
  const { t } = useTranslation();
  const [country, setCountry] = useState(currentCountry || 'Spain');
  const [rate, setRate] = useState((currentRate || 2.8).toString());
  const { run: runSave, pending: isSaving } = useSubmitOnce();
  const { run: runSync, pending: isSyncing } = useSubmitOnce();

  const handleCountrySelect = (selectedCountry: string) => {
    setCountry(selectedCountry);
    if (COUNTRY_INFLATION_PRESETS[selectedCountry] !== undefined) {
      setRate(COUNTRY_INFLATION_PRESETS[selectedCountry].toString());
    }
  };

  const handleAutoSyncSpain = () =>
    runSync(async () => {
      try {
        const res = await authorizedFetch('/api/user/sync-inflation', { method: 'POST' });
        if (res.ok) {
          const data = await res.json();
          setCountry('Spain');
          setRate(data.annualInflationRate.toString());
        }
      } catch (err) {
        console.error('Failed to sync Spain inflation:', err);
      }
    });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericRate = parseFloat(rate) || 0;

    await runSave(async () => {
      try {
        await authorizedFetch('/api/user/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            country,
            annualInflationRate: numericRate,
          }),
        });

        onUpdate(country, numericRate);
        onClose();
      } catch (err) {
        console.error('Failed to update inflation config:', err);
      }
    });
  };

  return (
    <Modal label={t('inflation.title')} onClose={onClose}>
      <div className="inflation-dialog">
        <header className="inflation-dialog__header">
          <span className="inflation-dialog__icon">
            <Globe size={22} aria-hidden="true" />
          </span>
          <div>
            <h2 className="dialog__title">{t('inflation.title')}</h2>
            <p className="inflation-dialog__subtitle">{t('inflation.subtitle')}</p>
          </div>
        </header>

        <div className="inflation-dialog__source">
          <div>
            <p className="inflation-dialog__source-title">{t('inflation.spainTitle')}</p>
            <p className="inflation-dialog__source-note">{t('inflation.spainSource')}</p>
          </div>
          <button type="button" className="btn-secondary-cancel inflation-dialog__sync" onClick={handleAutoSyncSpain} disabled={isSyncing}>
            <RefreshCw size={13} className={isSyncing ? 'animate-spin' : ''} aria-hidden="true" /> {isSyncing ? t('inflation.syncing') : t('inflation.sync')}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="inflation-dialog__form">
          <label className="form-group">
            <span className="form-label">{t('inflation.country')}</span>
            <select className="form-input" value={country} onChange={(e) => handleCountrySelect(e.target.value)}>
              {Object.keys(COUNTRY_INFLATION_PRESETS).map((c) => (
                <option key={c} value={c}>
                  {t('inflation.countryOption', { country: dataLabel(t, 'country', c), rate: formatUpTo(COUNTRY_INFLATION_PRESETS[c], 1) })}
                </option>
              ))}
              <option value="Custom">{t('inflation.customCountry')}</option>
            </select>
          </label>

          <label className="form-group">
            <span className="form-label">{t('inflation.rate')}</span>
            <span className="inflation-dialog__rate">
              <input className="form-input" type="number" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} required />
              <Percent size={16} aria-hidden="true" />
            </span>
          </label>

          <div className="modal-footer">
            <button type="button" className="btn-secondary-cancel" onClick={onClose}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="btn-primary-apply inflation-dialog__save" disabled={isSaving} aria-busy={isSaving}>
              <Check size={16} aria-hidden="true" /> {isSaving ? t('inflation.saving') : t('inflation.save')}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
