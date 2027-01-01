import LegalPage, { type LegalSection } from './LegalPage';

const SECTIONS: readonly LegalSection[] = (['who', 'service', 'advice', 'figures', 'demo', 'use', 'delete', 'liability', 'changes', 'law'] as const).map(
  (name) => ({ title: `terms.${name}.title`, lines: [`terms.${name}.body`] }),
);

/** The terms of use. Public, like the privacy page. */
export default function TermsPage() {
  return <LegalPage title="terms.title" intro="terms.intro" sections={SECTIONS} contact="terms.contact.body" />;
}
