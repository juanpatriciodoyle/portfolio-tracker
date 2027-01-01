import LegalPage, { type LegalSection } from './LegalPage';

const SECTIONS: readonly LegalSection[] = [
  { title: 'privacy.who.title', lines: ['privacy.who.body'] },
  { title: 'privacy.stored.title', lines: ['privacy.stored.account', 'privacy.stored.sealed', 'privacy.stored.readable', 'privacy.stored.passkey', 'privacy.stored.order', 'privacy.stored.name'] },
  { title: 'privacy.basis.title', lines: ['privacy.basis.service', 'privacy.basis.security'] },
  { title: 'privacy.others.title', lines: ['privacy.others.google', 'privacy.others.captcha', 'privacy.others.market', 'privacy.others.pdf'] },
  { title: 'privacy.browser.title', lines: ['privacy.browser.body', 'privacy.browser.game'] },
  { title: 'privacy.cookies.title', lines: ['privacy.cookies.body'] },
  { title: 'privacy.backups.title', lines: ['privacy.backups.logs', 'privacy.backups.server', 'privacy.backups.copies'] },
  { title: 'privacy.delete.title', lines: ['privacy.delete.body', 'privacy.delete.demo'] },
  { title: 'privacy.rights.title', lines: ['privacy.rights.body', 'privacy.rights.complaint'], link: { href: 'https://www.aepd.es', label: 'www.aepd.es' } },
];

/** What the app stores and who else sees anything. Public: it is read before signing in, and needs no session. */
export default function PrivacyPage() {
  return <LegalPage title="privacy.title" intro="privacy.intro" sections={SECTIONS} contact="privacy.contact.body" />;
}
