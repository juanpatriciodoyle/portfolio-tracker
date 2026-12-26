/**
 * A shooting star crosses the sky on every crossing. Once a trip it comes down in the sea ahead and floats there: reach
 * it and for a few seconds its light is theirs, white, all round and free.
 */
export type StarState = 'waiting' | 'crossing' | 'falling' | 'floating' | 'held' | 'gone';

export interface Star {
  state: StarState;
  /** Seconds in this state; while waiting, seconds spent at sea on this leg. */
  time: number;
  /** Seconds at sea before it crosses, below 0 while not yet chosen. */
  due: number;
  /** This one comes down. */
  falls: boolean;
  /** Where it comes down, along the sea. */
  x: number;
  /** One has already come down on this trip. */
  fallen: boolean;
}

export const STAR = {
  /** The streak across the sky, the fall to the sea, how long it floats and how long its light lasts. */
  crossing: 1.1,
  falling: 1.5,
  floating: 7,
  held: 6,
  /** When it shows itself, in seconds at sea. */
  soonest: 1.5,
  latest: 6,
  /** How far ahead it comes down. */
  near: 7,
  far: 10,
  /** How close the boat must come to catch it. */
  reach: 1.5,
  /** How far its light drives things away. */
  light: 9,
} as const;

export const newStar = (fallen = false): Star => ({ state: 'waiting', time: 0, due: -1, falls: false, x: 0, fallen });

export interface Sky {
  boatX: number;
  facing: 1 | -1;
  atSea: boolean;
  /** The crossing on the way home: if none has fallen yet, this one does. */
  homeward: boolean;
  /** The water it may come down in. */
  from: number;
  to: number;
}

export function stepStar(star: Star, sky: Sky, seconds: number, random: () => number): 'star' | 'caught' | null {
  const enter = (state: StarState) => {
    star.state = state;
    star.time = 0;
  };
  switch (star.state) {
    case 'waiting': {
      if (!sky.atSea) return null;
      if (star.due < 0) {
        star.due = STAR.soonest + random() * (STAR.latest - STAR.soonest);
        star.falls = !star.fallen && (sky.homeward || random() < 0.5);
      }
      star.time += seconds;
      if (star.time < star.due) return null;
      enter('crossing');
      return 'star';
    }
    case 'crossing':
      star.time += seconds;
      if (star.time >= STAR.crossing) {
        if (!star.falls) enter('gone');
        else {
          star.x = Math.max(sky.from, Math.min(sky.to, sky.boatX + sky.facing * (STAR.near + random() * (STAR.far - STAR.near))));
          star.fallen = true;
          enter('falling');
        }
      }
      return null;
    case 'falling':
      star.time += seconds;
      if (star.time >= STAR.falling) enter('floating');
      return null;
    case 'floating':
      star.time += seconds;
      if (Math.abs(sky.boatX - star.x) <= STAR.reach) {
        enter('held');
        return 'caught';
      }
      if (star.time >= STAR.floating) enter('gone');
      return null;
    case 'held':
      star.time += seconds;
      if (star.time >= STAR.held) enter('gone');
      return null;
    case 'gone':
      star.time += seconds;
      return null;
  }
}
