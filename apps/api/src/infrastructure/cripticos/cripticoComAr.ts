import { z } from 'zod';
import type { CripticoSource } from '../../application/ports';
import { addDays, epochDay } from '../../contracts/calendarDate';
import type { Criptico } from '../../contracts/criptico';
import { calendarDateSchema } from '../../contracts/primitives';
import type { CalendarDate } from '../../contracts/vocabulary';
import { answerOf, checked, fetchText, partsOf, plain, RECENT, TIMEOUT_MS, withoutCount } from './page';

const DATA = 'https://criptico.com.ar/cripticos.js';
const SITE = { name: 'criptico.com.ar', url: 'https://criptico.com.ar/' };

const entrySchema = z.object({
  pista: z.string().max(300),
  respuesta: z.string().max(60),
  definicion: z.string().max(200).nullish(),
  indicador: z.string().max(200).nullish(),
  material: z.string().max(200).nullish(),
  explicacion: z.string().max(600).nullish(),
});

/** The text of a `window.NAME="…";` or `window.NAME=1;` in the script. */
const setting = (script: string, name: string): string | undefined => new RegExp(`window\\.${name}="?([^";]{1,20})"?;`).exec(script)?.[1];

/** The list after `window.CRIPTICOS=`, found by its brackets and read as data. The script is never run. */
function listIn(script: string): unknown[] {
  const at = script.indexOf('window.CRIPTICOS=');
  const start = at < 0 ? -1 : script.indexOf('[', at);
  let depth = 0;
  let quoted = false;
  for (let i = start; start >= 0 && i < script.length; i += 1) {
    const char = script[i];
    if (quoted) {
      if (char === '\\') i += 1;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === '[') depth += 1;
    else if (char === ']' && (depth -= 1) === 0) return z.array(z.unknown()).parse(JSON.parse(script.slice(start, i + 1)));
  }
  throw new Error('criptico.com.ar: no list of clues in its file');
}

/**
 * criptico.com.ar: one script with every clue, released a batch a day from a first day, with two batches on its "double
 * night". The same rule is followed here, so nothing is shown before the site shows it, and one clue is taken a day.
 */
export class CripticoComArSource implements CripticoSource {
  readonly name = SITE.name;

  constructor(
    private readonly fetchFn: typeof fetch = fetch,
    private readonly timeoutMs = TIMEOUT_MS
  ) {}

  async recent(today: CalendarDate): Promise<Criptico[]> {
    const script = await fetchText(DATA, this.fetchFn, this.timeoutMs);
    const first = calendarDateSchema.parse(setting(script, 'INICIO'));
    const perDay = z.coerce.number().int().min(1).max(50).parse(setting(script, 'CRIPTICOS_POR_DIA'));
    const double = calendarDateSchema.safeParse(setting(script, 'NOCHE_DOBLE'));
    const doubleDay = double.success ? epochDay(double.data) - epochDay(first) + 1 : 0;
    const list = listIn(script);
    const day = epochDay(today) - epochDay(first) + 1;
    // The batches out by today; after the double night they run one ahead of the days.
    const out = Math.min(day + (doubleDay > 0 && day > doubleDay ? 1 : 0), Math.ceil(list.length / perDay));
    const clues: Criptico[] = [];
    for (let batch = out; batch >= 1 && clues.length < RECENT; batch -= 1) {
      // The double night's second batch is the same day as its first.
      if (doubleDay > 0 && batch === doubleDay + 1) continue;
      const entry = entrySchema.safeParse(list[(batch - 1) * perDay]);
      if (!entry.success) continue;
      const date = addDays(first, doubleDay > 0 && batch > doubleDay ? batch - 2 : batch - 1);
      const { pista, respuesta, definicion, indicador, material, explicacion } = entry.data;
      const clue = checked({
        id: `${SITE.name}:${date}`,
        day: date,
        parts: partsOf(withoutCount(plain(pista)), [
          { role: 'def', text: definicion ?? undefined },
          { role: 'ind', text: indicador ?? undefined },
          { role: 'fod', text: material ?? undefined },
        ]),
        answer: answerOf(respuesta),
        explanation: explicacion ? plain(explicacion) : null,
        author: null,
        site: SITE,
      });
      if (clue) clues.push(clue);
    }
    return clues;
  }
}
