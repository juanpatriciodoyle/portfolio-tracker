import { useTranslation } from '../i18n/useTranslation';
import { PRIVACY_PATH, TERMS_PATH } from '../lib/privacyPath';
import './legalFooter.css';

/** Whose this is, and the two legal pages. */
export default function LegalFooter() {
  const { t } = useTranslation();
  return (
    <div className="legal-footer">
      <span>{t('legal.copyright')}</span>
      <a href={PRIVACY_PATH}>{t('privacy.link')}</a>
      <a href={TERMS_PATH}>{t('terms.link')}</a>
    </div>
  );
}
