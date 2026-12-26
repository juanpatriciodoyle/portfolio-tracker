/**
 * What the browser remembers between visits: trips won, who has been saved, whose turn it is to need saving, the keys
 * already shown and whether the sound is on. One entry, checked as it is read: anything else is a first visit.
 */
import { z } from 'zod';
import { CUES, type Cue } from './cueState';
import { NIGHTS_BUILT } from './nights';
import { FRIENDS, type Friend } from './rescue';

export const KEEP_KEY = 'login.sea';

export interface Kept {
  trips: number;
  saved: Friend[];
  turn: number;
  learnt: Cue[];
  sound: boolean;
}

/** A list of known names: whatever else it holds is left out, so that a name from another version loses only itself. */
const known = <T extends string>(names: readonly T[]) => z.array(z.string()).transform((list) => names.filter((name) => list.includes(name)));

/** Made as it is read, not as the module loads: the lists of names come from modules that import this one. */
const schema = () =>
  z.object({
    trips: z.number().int().min(0).max(9999),
    saved: known(FRIENDS),
    turn: z.number().int().min(0).max(999999),
    learnt: known(CUES),
    sound: z.boolean(),
  });

export const newKept = (): Kept => ({ trips: 0, saved: [], turn: 0, learnt: [], sound: true });

export function readKept(raw: string | null): Kept {
  if (raw === null) return newKept();
  try {
    const parsed = schema().safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : newKept();
  } catch {
    return newKept();
  }
}

/** How hard the next trip is: a level more for every one won, up to the last built. */
export const levelOf = (trips: number): number => Math.min(NIGHTS_BUILT, 1 + trips);
