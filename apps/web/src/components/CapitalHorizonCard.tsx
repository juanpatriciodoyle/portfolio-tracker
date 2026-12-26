import { AnimatePresence } from 'motion/react';
import { Check } from 'lucide-react';
import { intlLocale } from '../i18n/locale';
import { useTranslation } from '../i18n/useTranslation';
import { useState } from 'react';
import { CAPITAL_MILESTONE_CATEGORIES, MAX_CAPITAL_MILESTONES, type CapitalHorizonResponse, type CapitalMilestone, type CapitalMilestoneCategory } from '../contracts';
import type { MutationResult } from '../lib/apiErrors';
import { barSlide } from '../lib/scale';
import CapitalMilestoneEditor from './CapitalMilestoneEditor';
import { CATEGORY_LABELS, formForPreset, formFromMilestone, toCapitalMilestone, type MilestoneForm } from './capitalMilestoneForm';
import { describeCapitalMilestone } from './describeCapitalHorizon';

interface CapitalHorizonCardProps {
  capitalHorizon: CapitalHorizonResponse;
  /** The city lived in today: whose monthly surplus sets the pace. */
  home?: string;
  /** The home lived in today is their own: a sabbatical is offered before a property. */
  ownsHome?: boolean;
  /** Replaces the whole list of goals. */
  onSave: (milestones: CapitalMilestone[]) => Promise<MutationResult>;
}

/** Presets offered on the empty card; "Venture" is still one click away inside the editor. */
const PRESETS: readonly CapitalMilestoneCategory[] = CAPITAL_MILESTONE_CATEGORIES.filter((category) => category !== 'VENTURE');

type Editing = { kind: 'new'; form: MilestoneForm } | { kind: 'existing'; id: string };

/** How far each goal is from the portfolio, and a quiet way to set or change one. */
export default function CapitalHorizonCard({ capitalHorizon, home, ownsHome = false, onSave }: CapitalHorizonCardProps) {
  const { t, locale } = useTranslation();
  const [editing, setEditing] = useState<Editing | null>(null);
  const stored = capitalHorizon.milestones.map(toCapitalMilestone);
  const active = capitalHorizon.milestones.filter(({ enabled }) => enabled);
  // What is still ahead comes first and in full; what is reached keeps one line each.
  const ahead = active.filter(({ achieved }) => !achieved);
  const reached = active.filter(({ achieved }) => achieved);
  const hasRoom = stored.length < MAX_CAPITAL_MILESTONES;
  const presets = ownsHome ? [...PRESETS].sort((a, b) => Number(b === 'SABBATICAL') - Number(a === 'SABBATICAL')) : PRESETS;

  const existing = editing?.kind === 'existing' ? capitalHorizon.milestones.find(({ id }) => id === editing.id) : undefined;
  const save = (milestone: CapitalMilestone) =>
    onSave(stored.some(({ id }) => id === milestone.id) ? stored.map((current) => (current.id === milestone.id ? milestone : current)) : [...stored, milestone]);

  return (
    <section className="capital-horizon" aria-label={t('capital.label')}>
      {active.length > 0 && <p className="capital-horizon__whole">{t('capital.whole')}</p>}
      {ahead.map((milestone) => {
        const view = describeCapitalMilestone(milestone, capitalHorizon, intlLocale(locale), t, home);
        return (
          <article key={milestone.id} className="capital-horizon__milestone">
            <div className="capital-horizon__top">
              <h3 className="capital-horizon__badge">{view.badge}</h3>
              <button type="button" className="profile-text-button" onClick={() => setEditing({ kind: 'existing', id: milestone.id })}>
                {t('capital.edit')}
              </button>
            </div>
            <p className="capital-horizon__to-go">{view.toGo}</p>
            <p className="capital-horizon__subtext">{view.subtext}</p>
            <div
              className="capital-horizon__track"
              role="progressbar"
              aria-label={view.progressLabel}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.floor(view.progress * 100)}
            >
              <div className="capital-horizon__fill" style={{ transform: barSlide(view.progress * 100) }} />
            </div>
          </article>
        );
      })}

      {reached.length > 0 && (
        <ul className="capital-horizon__reached">
          {reached.map((milestone) => {
            const view = describeCapitalMilestone(milestone, capitalHorizon, intlLocale(locale), t, home);
            return (
              <li key={milestone.id}>
                <Check size={16} aria-hidden="true" />
                <h3 className="capital-horizon__done">{view.badge}</h3>
                <span className="capital-horizon__done-amount">{view.needed}</span>
                <button type="button" className="profile-text-button" onClick={() => setEditing({ kind: 'existing', id: milestone.id })}>
                  {t('capital.edit')}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {hasRoom && (
        <div className={`capital-horizon__ghost${ahead.length === 0 ? ' is-empty' : ''}`}>
          {/* With nothing left ahead, the next one is suggested rather than left for the person to think of. */}
          {ahead.length === 0 && reached.length > 0 && <p className="capital-horizon__next">{t('capital.next')}</p>}
          <button type="button" className="profile-text-button" onClick={() => setEditing({ kind: 'new', form: formForPreset('CUSTOM', t) })}>
            {t('capital.set')}
          </button>
          {ahead.length === 0 &&
            presets.filter((category) => !active.some((milestone) => milestone.category === category)).map((category) => (
              <button key={category} type="button" className="profile-toggle-button" onClick={() => setEditing({ kind: 'new', form: formForPreset(category, t) })}>
                {t(CATEGORY_LABELS[category])}
              </button>
            ))}
        </div>
      )}

      <AnimatePresence>
        {editing?.kind === 'new' && (
          <CapitalMilestoneEditor
            key="new"
            initial={editing.form}
            id={crypto.randomUUID()}
            currency={capitalHorizon.currency}
            onSave={save}
            onClose={() => setEditing(null)}
          />
        )}
        {existing && (
          <CapitalMilestoneEditor
            key={existing.id}
            initial={formFromMilestone(existing, capitalHorizon.currency)}
            id={existing.id}
            currency={capitalHorizon.currency}
            onSave={save}
            onDelete={() => onSave(stored.filter(({ id }) => id !== existing.id))}
            onClose={() => setEditing(null)}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
