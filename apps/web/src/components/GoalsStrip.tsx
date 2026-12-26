import type { CSSProperties } from 'react';
import { intlLocale } from '../i18n/locale';
import { useTranslation } from '../i18n/useTranslation';
import type { HomeGoals } from '../hooks/useHomeGoals';
import { goalsStrip, type GoalsLayout } from '../lib/goalsStrip';
import { barSlide } from '../lib/scale';
import { HelpTip } from './HelpTip';

interface GoalsStripProps extends GoalsLayout {
  goals: HomeGoals;
  onOpenProfile: () => void;
}

/** Arrives with the hero's last step: the stylesheet turns the step into a delay. */
const ARRIVAL: CSSProperties = { ['--i' as string]: 5 };

/**
 * What the person keeps each month and what the portfolio could pay, one card each with a figure and a bar. With no home
 * or income to speak from it is one quiet prompt toward the profile.
 */
export default function GoalsStrip({ goals, onOpenProfile, first = 'keep', amountAbove = false }: GoalsStripProps) {
  const { t, locale } = useTranslation();
  if (!goals.ready) return null;
  const view = goalsStrip(goals, t, intlLocale(locale), { first, amountAbove });

  if (view.kind === 'prompt') {
    return (
      <section className="goals-strip goals-strip--prompt hero__enter" style={ARRIVAL} aria-label={t('goals.section')}>
        <p className="goals-strip__text">{t('goals.prompt')}</p>
        <button type="button" className="goals-strip__link" onClick={onOpenProfile}>
          {t('goals.promptAction')}
        </button>
      </section>
    );
  }

  return (
    <section className="goals-strip goals-strip--cards hero__enter" style={ARRIVAL} aria-label={t('goals.section')}>
      <div className="goals-strip__cards">
        {view.cards.map((card) => (
          <div key={card.key} className="goal-card surface-lit" data-goal={card.key}>
            <p className="goal-card__label">{card.label}</p>
            {card.figure !== null && (
              <p className="goal-card__amount">
                <strong>{card.figure}</strong> <span>{card.unit}</span>
                {card.help && <HelpTip term={card.label} text={card.help} />}
              </p>
            )}
            {card.progress !== null && (
              <span className="goal-card__track" aria-hidden="true">
                <span className={`goal-card__fill goal-card__fill--${card.key}`} style={{ transform: barSlide(card.progress * 100) }} />
              </span>
            )}
            {card.caption && <p className="goal-card__caption">{card.caption}</p>}
            {card.note && <p className="goal-card__caption">{card.note}</p>}
          </div>
        ))}
      </div>
      <button type="button" className="goals-strip__link" onClick={onOpenProfile}>
        {t('goals.more')}
      </button>
    </section>
  );
}

/**
 * Holds the strip's place above the chart while its figures are read, so the chart does not jump. `short`: the month is
 * expected to come up short, so the first card has no bar and the second no line about what keeping could add.
 */
export function GoalsStripWaiting({ short = false }: { short?: boolean }) {
  return (
    <div className="goals-strip goals-strip--cards goals-strip--waiting" aria-hidden="true">
      <div className="goals-strip__cards">
        {['keep', 'pays'].map((key) => (
          <div key={key} className="goal-card surface-lit">
            <p className="goal-card__label">&nbsp;</p>
            <p className="goal-card__amount">
              <strong>&nbsp;</strong>
            </p>
            {(!short || key === 'pays') && <span className="goal-card__track" />}
            <p className="goal-card__caption">&nbsp;</p>
            {/* The line about what keeping could add wraps to two on a phone. */}
            {!short && key === 'pays' && <p className="goal-card__caption goal-card__caption--wrapped">&nbsp;</p>}
          </div>
        ))}
      </div>
      <span className="goals-strip__link">&nbsp;</span>
    </div>
  );
}
