import { ArrowLeft } from 'lucide-react';
import { useAppConfig } from '../hooks/useAppConfig';
import LanguageSelector from '../i18n/LanguageSelector';
import type { MessageKey } from '../i18n/catalogs';
import { useTranslation } from '../i18n/useTranslation';
import LegalFooter from './LegalFooter';
import './privacy.css';

export interface LegalSection {
  title: MessageKey;
  lines: readonly MessageKey[];
  /** An address outside the app, under the lines. */
  link?: { href: string; label: string };
}

interface LegalPageProps {
  title: MessageKey;
  intro: MessageKey;
  sections?: readonly LegalSection[];
  /** What the contact address is for. It is shown only when the server has one. */
  contact?: MessageKey;
}

function Contact({ body }: { body: MessageKey }) {
  const { t } = useTranslation();
  const { contactEmail } = useAppConfig();
  if (!contactEmail) return null;
  return (
    <section>
      <h2>{t('privacy.contact.title')}</h2>
      <p>
        {t(body)} <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
      </p>
    </section>
  );
}

/** A page of plain text that stands alone: a way back, the language, the text and the footer. */
export default function LegalPage({ title, intro, sections = [], contact }: LegalPageProps) {
  const { t } = useTranslation();

  return (
    <div className="legal-page">
      <header className="legal-page__header">
        <a className="legal-page__back" href="/">
          <ArrowLeft size={16} aria-hidden="true" /> {t('privacy.back')}
        </a>
        <LanguageSelector />
      </header>
      <main className="legal-page__content">
        <h1>{t(title)}</h1>
        <p>{t(intro)}</p>
        {sections.map((section) => (
          <section key={section.title}>
            <h2>{t(section.title)}</h2>
            <ul>
              {section.lines.map((line) => (
                <li key={line}>{t(line)}</li>
              ))}
            </ul>
            {section.link && (
              <p>
                <a href={section.link.href}>{section.link.label}</a>
              </p>
            )}
          </section>
        ))}
        {contact && <Contact body={contact} />}
      </main>
      <footer className="legal-page__footer">
        <LegalFooter />
      </footer>
    </div>
  );
}
