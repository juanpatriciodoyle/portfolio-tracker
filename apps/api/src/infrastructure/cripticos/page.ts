/** What the readers of the críptico sites share. Everything they read is text from outside: bounded, and never run. */
import { cripticoSchema, foldLetters, type Criptico, type CripticoRole } from '../../contracts/criptico';

/** How long a site has to answer, the most it may send, and how many days back its clues are worth keeping. */
export const TIMEOUT_MS = 4000;
const MOST_BYTES = 2_000_000;
export const RECENT = 10;

/** A page or a data file. The client names itself and nobody else. */
export async function fetchText(url: string, fetchFn: typeof fetch, timeoutMs: number): Promise<string> {
  const { host } = new URL(url);
  const response = await fetchFn(url, { signal: AbortSignal.timeout(timeoutMs), headers: { 'User-Agent': 'cripticos-reader/1.0' } });
  if (!response.ok) throw new Error(`${host} answered HTTP ${response.status}`);
  const reader = response.body?.getReader();
  if (!reader) throw new Error(`${host} sent nothing`);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks).toString('utf8');
    size += value.byteLength;
    if (size > MOST_BYTES) {
      await reader.cancel();
      throw new Error(`${host} sent too much`);
    }
    chunks.push(value);
  }
}

const ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Text to be shown as it is: tags dropped, entities read, spaces collapsed. */
export function plain(text: string): string {
  return text
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(?:#(\d{1,6})|#x([0-9a-f]{1,5})|([a-z]{2,6}));/gi, (whole, decimal: string, hex: string, name: string) =>
      name ? (ENTITIES[name.toLowerCase()] ?? whole) : String.fromCodePoint(Math.min(0x10ffff, decimal ? Number(decimal) : parseInt(hex, 16)))
    )
    .replace(/[\p{Cc}\s]+/gu, ' ')
    .trim()
    .normalize('NFC');
}

/** A clue without the letter count at its end, which we write ourselves. */
export const withoutCount = (clue: string): string => clue.replace(/\s*\(\s*\d+(?:\s*[,-]\s*\d+)*\s*\)\s*\.?\s*$/, '');

/** An answer as the boxes take it: capitals without accents, words apart by one space. */
export const answerOf = (word: string): string =>
  foldLetters(word)
    .split(/[^A-ZÑ]+/)
    .filter(Boolean)
    .join(' ');

/** Accents and capitals aside, letter for letter, so that places in it are places in the text. */
const flat = (text: string): string =>
  [...text]
    .map((letter) => {
      const folded = foldLetters(letter);
      return folded.length === letter.length ? folded : letter;
    })
    .join('');

/**
 * Cuts a clue into parts: each named stretch where it first appears word for word, and plain text between. One that is
 * not there, or overlaps one named before it, is left out.
 */
export function partsOf(clue: string, named: readonly { role: CripticoRole; text: string | undefined }[]): Criptico['parts'] {
  const whole = flat(clue);
  const found: { from: number; to: number; role: CripticoRole }[] = [];
  for (const { role, text } of named) {
    const wanted = flat(plain(text ?? ''));
    const from = wanted ? whole.indexOf(wanted) : -1;
    const to = from + wanted.length;
    if (from < 0 || found.some((other) => from < other.to && to > other.from)) continue;
    found.push({ from, to, role });
  }
  const parts: Criptico['parts'] = [];
  let at = 0;
  for (const { from, to, role } of found.sort((a, b) => a.from - b.from)) {
    if (from > at) parts.push({ text: clue.slice(at, from), role: '' });
    parts.push({ text: clue.slice(from, to), role });
    at = to;
  }
  if (at < clue.length) parts.push({ text: clue.slice(at), role: '' });
  return parts;
}

/** A clue held to the contract, or null: what does not fit is not shown. */
export function checked(clue: unknown): Criptico | null {
  const parsed = cripticoSchema.safeParse(clue);
  return parsed.success ? parsed.data : null;
}
