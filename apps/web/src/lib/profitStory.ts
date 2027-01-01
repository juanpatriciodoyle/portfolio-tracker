import type { ProfitStory } from '../contracts';
import type { Translate } from '../i18n/translate';

export interface StoryWords {
  t: Translate;
  /** An amount in the person's currency, as written on screen. Given the size of a change, never its sign. */
  money: (amount: number) => string;
  /** Names joined the way the language joins them: "A and B". */
  list: (names: string[]) => string;
}

/** The story in the person's language: one short sentence per fact, never a judgement and never advice. */
export function describeProfitStory(story: ProfitStory, { t, money, list }: StoryWords): string {
  const sentences: string[] = [];

  if (story.mostlyOne) {
    sentences.push(t('story.mostlyOne', { name: story.mostlyOne.name }));
  } else if (story.contributors.length > 0) {
    const made = story.contributors.reduce((sum, holding) => sum + holding.profit, 0);
    sentences.push(t('story.made', { count: story.contributors.length, names: list(story.contributors.map((holding) => holding.name)), amount: money(made) }));
  }

  if (story.detractor) {
    sentences.push(t(story.detractor.stillHeld ? 'story.down' : 'story.lost', { name: story.detractor.name, amount: money(-story.detractor.profit) }));
  }

  if (story.index) {
    const { difference, same } = story.index;
    if (same) sentences.push(t('story.index.same'));
    else sentences.push(t(difference > 0 ? 'story.index.less' : 'story.index.more', { amount: money(Math.abs(difference)) }));
  }

  return sentences.join(' ');
}
