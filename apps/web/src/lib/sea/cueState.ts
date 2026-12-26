/**
 * The things that are taught the first time they show, and the moment showing now. Kept apart from the rules that show
 * them, with no imports, because the world and the browser's memory need these while they are still loading.
 */

/** One for each thing, however it is answered. In the order they are taken when several wait to be shown. */
export const CUES = ['shark', 'wave', 'crack', 'squid', 'orca', 'jelly', 'rock', 'spout', 'dog', 'turtle', 'fisher', 'shutters', 'gears', 'candles'] as const;
export type Cue = (typeof CUES)[number];

export interface CueState {
  now: Cue | null;
  /** Where the thing it answers is. */
  x: number;
  y: number;
  z: number;
  /** Seconds of the sea's time it has been shown. */
  time: number;
  /** Seconds of the sea's time still to go by before another may be shown. */
  rest: number;
}

export const newCue = (): CueState => ({ now: null, x: 0, y: 0, z: 0, time: 0, rest: 0 });
