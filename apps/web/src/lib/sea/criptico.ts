/**
 * The day's críptico as the browser plays it: the boxes to fill, what each help shows, and which clue is held on to until
 * the lighthouse is reached. Pure: the day and what was kept are passed in.
 */
import { z } from 'zod';
import { CRIPTICO_DONE_LIMIT, cripticoSchema, foldLetters, type Criptico } from '../../contracts/criptico';

/** The letters of an answer, or of what was typed, and nothing else. */
export const lettersOf = (text: string): string => foldLetters(text).replace(/[^A-ZÑ]/g, '');

/** The length of each word of the answer. */
export const wordsOf = (answer: string): number[] => answer.split(' ').map((word) => word.length);

/** The parts of the clue a help can point out, in the order they are given away. */
const pointed = (clue: Criptico) => (['def', 'ind'] as const).filter((role) => clue.parts.some((part) => part.role === role));

/** What `helps` asks for show: the definition, then the indicator, then one letter at a time from the left. */
export function helpShown(clue: Criptico, helps: number): { roles: ('def' | 'ind')[]; letters: number } {
  const roles = pointed(clue);
  return { roles: roles.slice(0, helps), letters: Math.min(lettersOf(clue.answer).length, Math.max(0, helps - roles.length)) };
}

/** The boxes: the letters help has given, then what has been typed, then the empty ones. */
export function boxes(answer: string, given: number, typed: string): string[] {
  const letters = lettersOf(answer);
  const mine = lettersOf(typed);
  return Array.from({ length: letters.length }, (_, index) => (index < given ? letters[index]! : (mine[index - given] ?? '')));
}

export const isRight = (answer: string, filled: readonly string[]): boolean => filled.join('') === lettersOf(answer);

const keptSchema = z.object({
  clue: cripticoSchema.nullable(),
  /** The day in Buenos Aires it was given. */
  day: z.string().max(10),
  solved: z.array(z.string().max(60)).max(CRIPTICO_DONE_LIMIT),
});
export type Kept = z.infer<typeof keptSchema>;
export const NOTHING_KEPT: Kept = { clue: null, day: '', solved: [] };

/** What the browser kept, checked: anything else is nothing. */
export function readKept(raw: string | null): Kept {
  try {
    const kept = keptSchema.safeParse(JSON.parse(raw ?? 'null'));
    return kept.success ? kept.data : NOTHING_KEPT;
  } catch {
    return NOTHING_KEPT;
  }
}

/** The clue still being worked on. */
export const unsolved = (kept: Kept): Criptico | null => (kept.clue && !kept.solved.includes(kept.clue.id) ? kept.clue : null);

/** The same, if it was given today: it stays until it is solved or a new day comes. */
export const heldFor = (kept: Kept, today: string): Criptico | null => (kept.day === today ? unsolved(kept) : null);

export const keeping = (kept: Kept, clue: Criptico, today: string): Kept => ({ ...kept, clue, day: today });

export const solving = (kept: Kept, id: string): Kept => ({ ...kept, solved: [...kept.solved.filter((other) => other !== id), id].slice(-CRIPTICO_DONE_LIMIT) });
