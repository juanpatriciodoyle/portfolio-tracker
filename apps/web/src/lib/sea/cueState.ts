/**
 * The keys that can be shown the first time, and the one showing now. Kept apart from the rules that show them, with no
 * imports, because the world and the browser's memory need these while they are still loading.
 */

/** In the order one gives way to another when several could be shown at once. */
export const CUES = ['hop', 'wave', 'crack', 'arm', 'eye', 'orca', 'jelly', 'rock', 'spout', 'light', 'dog', 'turtle', 'fisher', 'shutters', 'gears', 'candles'] as const;
export type Cue = (typeof CUES)[number];

export interface CueState {
  now: Cue | null;
  /** Where the thing it answers is. */
  x: number;
  y: number;
  z: number;
  /** Seconds it has been shown. */
  time: number;
  /** One left unanswered too long: not shown again until what brought it has gone. */
  waited: Cue | null;
}

export const newCue = (): CueState => ({ now: null, x: 0, y: 0, z: 0, time: 0, waited: null });
