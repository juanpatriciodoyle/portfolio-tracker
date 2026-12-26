// GENERATED FILE: do not edit. Source of truth: apps/api/src/contracts. Run `npm run contracts:sync` at the repo root.
import { z } from 'zod';
import { calendarDateSchema } from './primitives';

/** One stretch of a clue and what it does in it: the definition, the indicator, the letters worked on, or nothing. */
export const cripticoRoleSchema = z.enum(['', 'def', 'ind', 'fod']);
export type CripticoRole = z.infer<typeof cripticoRoleSchema>;

/**
 * A Spanish cryptic clue from another site. Everything in it came from outside: it is bounded here and only ever shown
 * as plain text.
 */
export const cripticoSchema = z.object({
  /** Its site and day. Stable, so that one already solved is not given again. */
  id: z.string().regex(/^[a-z.]{4,40}:\d{4}-\d{2}-\d{2}$/),
  day: calendarDateSchema,
  parts: z.array(z.object({ text: z.string().min(1).max(200), role: cripticoRoleSchema })).min(1).max(24),
  /** Capitals without accents, Ñ kept, words apart by one space. */
  answer: z.string().max(30).regex(/^[A-ZÑ]+( [A-ZÑ]+){0,4}$/),
  explanation: z.string().max(600).nullable(),
  author: z.string().min(1).max(60).nullable(),
  /** Shown with every clue, linked. */
  site: z.object({ name: z.string().min(1).max(40), url: z.url({ protocol: /^https$/ }) }),
});
export type Criptico = z.infer<typeof cripticoSchema>;

/** How many solved clues the browser tells the server about: the latest ones. */
export const CRIPTICO_DONE_LIMIT = 30;

/** `GET /api/cripticos?done=a,b`: the newest clue not already solved. Public. */
export const cripticoQuerySchema = z.object({ done: z.string().max(CRIPTICO_DONE_LIMIT * 52).optional() });
export const cripticoResponseSchema = z.object({ criptico: cripticoSchema.nullable() });
export type CripticoResponse = z.infer<typeof cripticoResponseSchema>;

/** Capitals without accents, as crosswords write them; Ñ is a letter of its own. */
export const foldLetters = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u0302\u0304-\u036f]/g, '')
    .normalize('NFC')
    .toUpperCase();

/** The day it is in Buenos Aires, where these clues come out: 'YYYY-MM-DD'. */
export function cripticoDay(instant: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(instant);
  const part = (type: string) => parts.find((each) => each.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
