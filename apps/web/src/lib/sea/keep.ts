/**
 * What is remembered. For as long as the page stays open: trips won, who has been saved, whose turn it is to need saving
 * and the keys already shown, so that a reload starts it all again. From one visit to the next, only whether the sound
 * is on: one entry, checked as it is read.
 */
import { z } from 'zod';
import type { Cue } from './cueState';
import { NIGHTS_BUILT } from './nights';
import type { Friend } from './rescue';

export const KEEP_KEY = 'login.sea';

export interface Kept {
  trips: number;
  saved: Friend[];
  turn: number;
  learnt: Cue[];
}

export const newKept = (): Kept => ({ trips: 0, saved: [], turn: 0, learnt: [] });

const entry = z.object({ sound: z.boolean() });

/** Whether the sound was left on: on, for a first visit or an entry that cannot be read. */
export function readSound(raw: string | null): boolean {
  if (raw === null) return true;
  try {
    const parsed = entry.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data.sound : true;
  } catch {
    return true;
  }
}

export const soundEntry = (sound: boolean): string => JSON.stringify({ sound });

/** How hard the next trip is: a level more for every one won, up to the last built. */
export const levelOf = (trips: number): number => Math.min(NIGHTS_BUILT, 1 + trips);
