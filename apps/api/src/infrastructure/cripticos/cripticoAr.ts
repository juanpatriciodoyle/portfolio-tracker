import { z } from 'zod';
import type { CripticoSource } from '../../application/ports';
import { cripticoRoleSchema, type Criptico } from '../../contracts/criptico';
import { calendarDateSchema } from '../../contracts/primitives';
import type { CalendarDate } from '../../contracts/vocabulary';
import { answerOf, checked, fetchText, plain, RECENT, TIMEOUT_MS } from './page';

const DATA = 'https://criptico.ar/puzzles.json';
const SITE = { name: 'criptico.ar', url: 'https://criptico.ar/' };

const entrySchema = z.object({
  date: calendarDateSchema,
  /** The word. */
  display: z.string().max(60),
  /** The clue in stretches, each with what it does. */
  segments: z.array(z.tuple([z.string().max(200), cripticoRoleSchema])).max(30),
  breakdown: z.string().max(600).nullish(),
  credit: z.string().max(60).nullish(),
});

/** criptico.ar: one file with every day's clue. */
export class CripticoArSource implements CripticoSource {
  readonly name = SITE.name;

  constructor(
    private readonly fetchFn: typeof fetch = fetch,
    private readonly timeoutMs = TIMEOUT_MS
  ) {}

  async recent(today: CalendarDate): Promise<Criptico[]> {
    const list = z.array(z.unknown()).parse(JSON.parse(await fetchText(DATA, this.fetchFn, this.timeoutMs)));
    const released = list.flatMap((item) => {
      const entry = entrySchema.safeParse(item);
      return entry.success && entry.data.date <= today ? [entry.data] : [];
    });
    const clues: Criptico[] = [];
    const days = new Set<string>();
    for (const { date, display, segments, breakdown, credit } of released.sort((a, b) => b.date.localeCompare(a.date))) {
      if (days.has(date)) continue;
      const clue = checked({
        id: `${SITE.name}:${date}`,
        day: date,
        parts: segments.filter(([text]) => text !== '').map(([text, role]) => ({ text, role })),
        answer: answerOf(display),
        explanation: breakdown ? plain(breakdown) : null,
        author: credit ? plain(credit) : null,
        site: SITE,
      });
      if (!clue) continue;
      days.add(date);
      clues.push(clue);
      if (clues.length === RECENT) break;
    }
    return clues;
  }
}
