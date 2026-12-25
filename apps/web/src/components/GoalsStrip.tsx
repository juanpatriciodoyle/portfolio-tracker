import type { CSSProperties } from 'react';
import { intlLocale } from '../i18n/locale';
import { useTranslation } from '../i18n/useTranslation';
import type { HomeGoals } from '../hooks/useHomeGoals';
import { goalsStrip } from '../lib/goalsStrip';
import { barSlide } from '../lib/scale';

interface GoalsStripProps {
  goals: HomeGoals;
  onOpenProfile: () => void;
}

/** Arrives with the hero's last step: the stylesheet turns the step into a delay. */
const ARRIVAL: CSSProperties = { ['--i' as string]: 5 };

/**
 * Under the chart: what the person keeps each month and what the portfolio could pay, one card each with a figure and
 * a bar. With no home or income to speak from it is one quiet prompt toward the profile.
 */
export default function GoalsStrip({ goals, onOpenProfile }: GoalsStripProps) {
  const { t, locale } = useTranslation();
  if (!goals.ready) return null;
  const view = goalsStrip(goals, t, intlLocale(locale));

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
            <p className="goal-card__amount">
              <strong>{card.figure}</strong> <span>{card.unit}</span>
            </p>
            {card.progress !== null && (
              <span className="goal-card__track" aria-hidden="true">
                <span className={`goal-card__fill goal-card__fill--${card.key}`} style={{ transform: barSlide(card.progress * 100) }} />
              </span>
            )}
            {card.caption && <p className="goal-card__caption">{card.caption}</p>}
          </div>
        ))}
      </div>
      <button type="button" className="goals-strip__link" onClick={onOpenProfile}>
        {t('goals.more')}
      </button>
    </section>
  );
}
