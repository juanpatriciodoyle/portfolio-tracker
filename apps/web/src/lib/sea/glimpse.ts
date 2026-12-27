/**
 * The round window on her, while they are far off. It opens for four things only: the paper lantern she sends; a flood,
 * while she takes in the asado and the washing; putting both back out once it has passed; and the wood for the oven.
 * From when it opens until it has shut, nothing comes for them.
 */
import { stirring } from './weather';
import { playable, PLACES, type World } from './world';

export type Glimpsed = 'send' | 'flood' | 'return' | 'wood';

/** Seconds it stays open for each. */
export const GLIMPSE: Record<Glimpsed, number> = { send: 4.5, flood: 9, return: 8.5, wood: 9 };
/** Seconds after it shuts before anything may come. */
export const SHUT = 0.8;
/** How far past the house the boat is once home is out of sight, in metres. */
export const UNSEEN = 24;

export interface Glimpse {
  about: Glimpsed | null;
  /** Seconds it is still open for, and until things may come again. */
  left: number;
  calm: number;
  /** What it has shown this trip: each is shown once. */
  done: Glimpsed[];
  /** A flood on the way out: what she took in is to be put back on the way home. */
  flooded: boolean;
}

export const newGlimpse = (): Glimpse => ({ about: null, left: 0, calm: 0, done: [], flooded: false });

/** Whether nothing may come for them. */
export const held = (glimpse: Glimpse): boolean => glimpse.calm > 0;

export function stepGlimpse(world: World, seconds: number): void {
  const { glimpse, phase, boat, weather, paper, course } = world;
  const flood = stirring(weather) && weather.kind === 'high';
  if (phase === 'out' && flood) glimpse.flooded = true;
  if (!playable(phase) || boat.x <= PLACES.house + UNSEEN) glimpse.left = 0;
  else {
    const due: Glimpsed | null = paper.mode === 'waiting' ? 'send' : flood ? 'flood' : phase === 'back' && glimpse.flooded ? 'return' : course.scene === 'wood' && glimpse.left === 0 ? 'wood' : null;
    if (due && !glimpse.done.includes(due)) {
      glimpse.done.push(due);
      Object.assign(glimpse, { about: due, left: GLIMPSE[due] });
    }
  }
  glimpse.left = Math.max(0, glimpse.left - seconds);
  if (glimpse.left > 0) glimpse.calm = SHUT;
  else {
    glimpse.calm = Math.max(0, glimpse.calm - seconds);
    if (glimpse.calm === 0) glimpse.about = null;
  }
}
