import { useEffect, useId, useState } from 'react';
import { Percent, Globe, Check, RefreshCw } from 'lucide-react';
import { INFLATION_COUNTRIES, INFLATION_COUNTRY_NAMES, OTHER_COUNTRY, publishedInflationResponse, syncInflationResponse, type InflationCountry, type InflationReading } from '../contracts';
import { apiCommand, apiRequest } from '../lib/apiClient';
import { classifyApiError } from '../lib/apiErrors';
import { useSubmitOnce } from '../hooks/useSubmitOnce';
import { dataLabel } from '../i18n/dataLabels';
import { useTranslation } from '../i18n/useTranslation';
import { flagEmoji } from '../lib/countries';
import { formatMonthYear, formatUpTo } from '../lib/money';
import Modal from './Modal';

const isFollowed = (country: string): country is InflationCountry => Object.hasOwn(INFLATION_COUNTRIES, country);

interface InflationSettingsModalProps {
  currentCountry: string;
  /** The rate the figures speak of now; absent while none is known. */
  currentRate?: number;
  /** Whether that rate is one the person typed. */
  rateTyped?: boolean;
  /** The published figure for the current country, when the screen already has it. */
  published?: InflationReading | null;
  onClose: () => void;
  onUpdate: (country: string, rate: number | undefined) => void;
}

export default function InflationSettingsModal({
  currentCountry,
  currentRate,
  rateTyped = false,
  published = null,
  onClose,
  onUpdate,
}: InflationSettingsModalProps) {
  const words = useTranslation();
  const { t } = words;
  const hintId = useId();
  const errorId = useId();
  /** Why the save did not go through, and the field it is about when the server says. */
  const [failure, setFailure] = useState<{ field?: 'country' | 'rate'; message: string } | null>(null);
  const savedCountry = currentCountry || 'Spain';
  const [country, setCountry] = useState(savedCountry);
  /** What the person typed for each country while the dialog is open; null (or nothing yet) follows the published figure. */
  const [typedFor, setTypedFor] = useState<Readonly<Record<string, string | null>>>(() => ({
    [savedCountry]: rateTyped && currentRate !== undefined ? String(currentRate) : null,
  }));
  const own = typedFor[country] ?? null;
  const setOwn = (rate: string | null) => {
    setFailure(null);
    setTypedFor((before) => ({ ...before, [country]: rate }));
  };
  const [readings, setReadings] = useState<ReadonlyMap<string, InflationReading>>(() => new Map(published ? [[savedCountry, published]] : []));
  const [listed, setListed] = useState(false);
  const { run: runSave, pending: isSaving } = useSubmitOnce();
  const { run: runSync, pending: isSyncing } = useSubmitOnce();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { countries } = await apiRequest('/api/user/inflation', publishedInflationResponse);
        if (!cancelled) setReadings((known) => new Map([...known, ...countries.map(({ country, ...reading }) => [country, reading] as const)]));
      } catch {
        // No published figure to show: the person can still type their own.
      } finally {
        if (!cancelled) setListed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const reading = readings.get(country);
  const value = own ?? (reading ? String(reading.percent) : '');
  const typed = own === null || own.trim() === '' ? null : Number(own);
  const isOwn = typed !== null && typed !== reading?.percent;
  const percent = (figure: number) => formatUpTo(figure, 1);

  const handleSync = () =>
    runSync(async () => {
      try {
        const { publishedInflation } = await apiRequest('/api/user/sync-inflation', syncInflationResponse, { method: 'POST', body: { country } });
        if (publishedInflation) setReadings((known) => new Map(known).set(country, publishedInflation));
      } catch {
        // The figure already on screen stays.
      }
    });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    setFailure(null);

    await runSave(async () => {
      try {
        // Null goes back to following the published figure.
        await apiCommand('/api/user/config', { method: 'POST', body: { country, annualInflationRate: isOwn ? typed : null } });
      } catch (error) {
        // The dialog stays open with what was typed, and says why nothing was saved.
        const failed = classifyApiError(error, words);
        const path = failed.kind === 'validation' ? failed.issues[0]?.path : undefined;
        setFailure({ field: path === 'annualInflationRate' ? 'rate' : path === 'country' ? 'country' : undefined, message: failed.message });
        return;
      }
      onUpdate(country, isOwn ? typed : reading?.percent);
      onClose();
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
            <p className="inflation-dialog__source-title">
              {isFollowed(country) ? t('inflation.countryTitle', { flag: flagEmoji(INFLATION_COUNTRIES[country].iso2), country: dataLabel(t, 'country', country) }) : t('inflation.customCountry')}
            </p>
            <p className="inflation-dialog__source-note">
              {!isFollowed(country)
                ? t('inflation.notFollowed')
                : reading
                  ? t('inflation.published', { percent: percent(reading.percent), month: formatMonthYear(`${reading.month}-01`) })
                  : t(listed ? 'inflation.publishedMissing' : 'inflation.loading')}
            </p>
          </div>
          {/* Unseen, not removed, where there is nothing to read: the dialog keeps its height. */}
          <button type="button" className="btn-secondary-cancel inflation-dialog__sync" style={isFollowed(country) ? undefined : { visibility: 'hidden' }} onClick={handleSync} disabled={isSyncing}>
            <RefreshCw size={13} className={isSyncing ? 'animate-spin' : ''} aria-hidden="true" /> {isSyncing ? t('inflation.syncing') : t('inflation.sync')}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="inflation-dialog__form">
          <label className="form-group">
            <span className="form-label">{t('inflation.country')}</span>
            <select
              className="form-input"
              value={country}
              onChange={(e) => {
                setFailure(null);
                setCountry(e.target.value);
              }}
              aria-invalid={failure?.field === 'country' || undefined}
              aria-describedby={failure?.field === 'country' ? errorId : undefined}
            >
              {INFLATION_COUNTRY_NAMES.map((name) => {
                const listedReading = readings.get(name);
                return (
                  <option key={name} value={name}>
                    {listedReading ? t('inflation.countryOption', { country: dataLabel(t, 'country', name), rate: percent(listedReading.percent) }) : dataLabel(t, 'country', name)}
                  </option>
                );
              })}
              <option value={OTHER_COUNTRY}>{t('inflation.customCountry')}</option>
            </select>
          </label>

          <div className="inflation-dialog__field">
            <label className="form-group">
              <span className="form-label">{t('inflation.rate')}</span>
              <span className="inflation-dialog__rate">
                <input className="form-input" type="number" step="0.1" value={value} onChange={(e) => setOwn(e.target.value)} required={!isFollowed(country)} aria-invalid={failure?.field === 'rate' || undefined} aria-describedby={failure?.field === 'rate' ? `${errorId} ${hintId}` : hintId} />
                <Percent size={16} aria-hidden="true" />
              </span>
            </label>
            {/* The line keeps its height, so the dialog does not move as a rate is typed. */}
            <p className="inflation-dialog__hint" id={hintId}>
              {reading && isOwn ? (
                <>
                  {t('inflation.own', { percent: percent(reading.percent) })}{' '}
                  <button type="button" className="inflation-dialog__use" onClick={() => setOwn(null)}>
                    {t('inflation.usePublished')}
                  </button>
                </>
              ) : reading ? (
                t('inflation.following')
              ) : null}
            </p>
          </div>

          {failure && (
            <p className="form-error-text" id={errorId} role="alert">
              {failure.message}
            </p>
          )}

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
