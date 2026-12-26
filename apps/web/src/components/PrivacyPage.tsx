import { ArrowLeft } from 'lucide-react';
import { useAppConfig } from '../hooks/useAppConfig';
import LanguageSelector from '../i18n/LanguageSelector';
import type { MessageKey } from '../i18n/catalogs';
import { useTranslation } from '../i18n/useTranslation';
import './privacy.css';

const SECTIONS: readonly { title: MessageKey; lines: readonly MessageKey[] }[] = [
  { title: 'privacy.stored.title', lines: ['privacy.stored.account', 'privacy.stored.sealed', 'privacy.stored.readable', 'privacy.stored.passkey', 'privacy.stored.order'] },
  { title: 'privacy.others.title', lines: ['privacy.others.google', 'privacy.others.captcha', 'privacy.others.fonts', 'privacy.others.market', 'privacy.others.pdf'] },
  { title: 'privacy.browser.title', lines: ['privacy.browser.body'] },
  { title: 'privacy.backups.title', lines: ['privacy.backups.logs', 'privacy.backups.server', 'privacy.backups.copies'] },
  { title: 'privacy.delete.title', lines: ['privacy.delete.body', 'privacy.delete.demo'] },
];

/** What the app stores and who else sees anything. Public: it is read before signing in, and needs no session. */
export default function PrivacyPage() {
  const { t } = useTranslation();
  const { contactEmail } = useAppConfig();

  return (
    <div className="privacy-page">
      <header className="privacy-page__header">
        <a className="privacy-page__back" href="/">
          <ArrowLeft size={16} aria-hidden="true" /> {t('privacy.back')}
        </a>
        <LanguageSelector />
      </header>
      <main className="privacy-page__content">
        <h1>{t('privacy.title')}</h1>
        <p>{t('privacy.intro')}</p>
        {SECTIONS.map((section) => (
          <section key={section.title}>
            <h2>{t(section.title)}</h2>
            <ul>
              {section.lines.map((line) => (
                <li key={line}>{t(line)}</li>
              ))}
            </ul>
          </section>
        ))}
        {contactEmail && (
          <section>
            <h2>{t('privacy.contact.title')}</h2>
            <p>
              {t('privacy.contact.body')} <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
