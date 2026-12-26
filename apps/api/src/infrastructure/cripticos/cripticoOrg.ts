import { z } from 'zod';
import type { CripticoSource } from '../../application/ports';
import type { Criptico } from '../../contracts/criptico';
import { calendarDateSchema } from '../../contracts/primitives';
import type { CalendarDate } from '../../contracts/vocabulary';
import { answerOf, checked, fetchText, partsOf, plain, TIMEOUT_MS, withoutCount } from './page';

const SITE = { name: 'criptico.org', url: 'https://criptico.org/' };

const dataSchema = z.object({
  date: calendarDateSchema,
  answer: z.string().max(60),
  definition: z.string().max(200).nullish(),
  indicator: z.string().max(200).nullish(),
  fodder: z.string().max(200).nullish(),
  breakdown: z.string().max(600).nullish(),
});

/** criptico.org: the one clue on its front page, with its answer in a block of data. */
export class CripticoOrgSource implements CripticoSource {
  readonly name = SITE.name;

  constructor(
    private readonly fetchFn: typeof fetch = fetch,
    private readonly timeoutMs = TIMEOUT_MS
  ) {}

  async recent(today: CalendarDate): Promise<Criptico[]> {
    const page = await fetchText(SITE.url, this.fetchFn, this.timeoutMs);
    const block = /<script[^>]*id="game-data"[^>]*>([\s\S]*?)<\/script>/.exec(page)?.[1];
    const line = /<h2[^>]*class="clue"[^>]*>([\s\S]*?)<\/h2>/.exec(page)?.[1];
    if (!block || !line) throw new Error('criptico.org: no clue on its page');
    const { date, answer, definition, indicator, fodder, breakdown } = dataSchema.parse(JSON.parse(block));
    if (date > today) return [];
    const clue = checked({
      id: `${SITE.name}:${date}`,
      day: date,
      parts: partsOf(withoutCount(plain(line)), [
        { role: 'def', text: definition ?? undefined },
        { role: 'ind', text: indicator ?? undefined },
        { role: 'fod', text: fodder ?? undefined },
      ]),
      answer: answerOf(answer),
      explanation: breakdown ? plain(breakdown) : null,
      author: null,
      site: SITE,
    });
    return clue ? [clue] : [];
  }
}
