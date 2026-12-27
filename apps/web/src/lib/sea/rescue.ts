/**
 * One crossing of each trip brings somebody who needs help, the three in turn: a dog on a crate (stop beside it and a
 * girl lifts it in), a turtle in a net (stop beside it and keep the light on while he cuts it), a fisherman whose lamp is
 * out (shine on it). Sail past and nobody is lost: they are simply not with them. Saved, each repays in their own way.
 */
import { COURSE, placeOn, type Course } from './course';

export const FRIENDS = ['dog', 'turtle', 'fisher'] as const;
export type Friend = (typeof FRIENDS)[number];

export type RescueState = 'none' | 'adrift' | 'saved' | 'lost';

export interface Rescue {
  who: Friend | null;
  state: RescueState;
  x: number;
  /** Seconds in this state. */
  time: number;
  /** How far the helping has got, 0 to 1. */
  progress: number;
}

/** Who is with them for the rest of the trip. */
export interface Aboard {
  dog: boolean;
  turtle: boolean;
  fisher: boolean;
}

/**
 * Where the turtle waits at the water's edge when she comes home with them, and where she lies by the fire after.
 * `feeder` is how far along the mother kneels to reach her head.
 */
export const ASHORE = { edge: { x: -0.3, z: 0.9 }, fire: { x: -1.95, z: 0.5 }, feeder: -1.65 } as const;
/** How far she has come: still at sea, waiting at the edge, being fed there, or up by the fire. */
export type Landing = 'sea' | 'edge' | 'fed' | 'fire';

export const RESCUE = {
  /** How near its middle the boat must be to reach a dog or a turtle, and how slowly it must be going. */
  reach: 2.6,
  still: 0.7,
  /** Seconds the helping takes: lifting the dog in, cutting the net, lighting his lamp. */
  lift: 1.3,
  cut: 1.8,
  lamp: 0.8,
  /** The furthest a light reaches his lamp from. */
  seen: 12,
  /** How far behind it is left when nobody stopped. */
  past: 9,
  /** Where each is seen, above the water. */
  height: { dog: 0.45, turtle: -0.1, fisher: 1.4 },
  /** Toward us or away from the plane of play: the crate and the net clear of the hull, the skiff behind. */
  depth: { dog: 1.5, turtle: 1.5, fisher: -1.7 },
} as const;

export const newRescue = (): Rescue => ({ who: null, state: 'none', x: 0, time: 0, progress: 0 });
export const noneAboard = (): Aboard => ({ dog: false, turtle: false, fisher: false });

/** Whose turn it is. A dog saved lives at home and never needs saving again. */
export function friendFor(turn: number, saved: readonly Friend[]): Friend {
  const waiting = FRIENDS.filter((friend) => friend !== 'dog' || !saved.includes('dog'));
  return waiting[turn % waiting.length]!;
}

export interface Meeting {
  course: Course;
  boatX: number;
  vx: number;
  /** Whether a light falls there, and whether their lantern is lit at all. */
  lit: (x: number, y: number, radius: number) => boolean;
  shining: boolean;
  /** Which friend is due, if one is. */
  due: () => Friend;
}

export type RescueNews = 'found' | 'saved' | 'lost' | null;

/** One step. The friend appears as the course reaches its rescue, and stays until helped or left behind. */
export function stepRescue(rescue: Rescue, meeting: Meeting, seconds: number): RescueNews {
  const { course, boatX } = meeting;
  rescue.time += seconds;
  if (rescue.state === 'none') {
    if (course.scene !== 'rescue' || course.leg === 0) return null;
    Object.assign(rescue, { who: meeting.due(), state: 'adrift', x: placeOn(course.leg, COURSE.there), time: 0, progress: 0 });
    return 'found';
  }
  if (rescue.state !== 'adrift') return null;
  const who = rescue.who!;
  const away = Math.abs(rescue.x - boatX);
  const alongside = away < RESCUE.reach && Math.abs(meeting.vx) < RESCUE.still;
  const lit = () => meeting.lit(rescue.x, RESCUE.height[who], 0.8);
  // Beside them, the turtle needs only the light held, wherever it points: with the mouse, pointing also steers.
  const helping = who === 'dog' ? alongside : who === 'turtle' ? alongside && (meeting.shining || lit()) : away < RESCUE.seen && lit();
  const takes = who === 'dog' ? RESCUE.lift : who === 'turtle' ? RESCUE.cut : RESCUE.lamp;
  // Stopping short of it, or losing the light, what has been done is undone slowly.
  rescue.progress = Math.max(0, Math.min(1, rescue.progress + (helping ? seconds : -seconds * 0.5) / takes));
  if (rescue.progress >= 1) {
    rescue.state = 'saved';
    rescue.time = 0;
    return 'saved';
  }
  if (course.leg !== 0 && (rescue.x - boatX) * course.leg < -RESCUE.past) {
    rescue.state = 'lost';
    rescue.time = 0;
    return 'lost';
  }
  return null;
}
