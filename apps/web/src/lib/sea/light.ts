/**
 * Light is the weapon. Held, it drives a creature back, but a full lantern lasts only a few seconds; tapped at the very
 * instant of an attack, it throws the attacker back.
 */
import { towards, wrapAngle } from './math';

export const LIGHT = {
  /** Seconds of light in a full lantern, and seconds to fill it again. */
  full: 4,
  refill: 10,
  /** How long a hit leaves it out. */
  dark: 8,
  range: 11,
  /** Half the width of the beam, in radians. */
  spread: 0.3,
  /** Seconds of light on a creature that drive it off. */
  repel: 0.7,
  /** How close to the bite a tap must land, and what a good one gives back. */
  flash: 0.22,
  reward: 4 / 3,
  /** A tap this soon after another is mashing, and never counts as a flash. */
  pause: 0.45,
  /** How fast the beam can swing round, in radians a second. */
  turn: 11,
} as const;

export interface Lantern {
  charge: number;
  /** Seconds left in the dark; 0 while it is lit. */
  dark: number;
  shining: boolean;
  /** Run dry while held: it waits for the button to be let go. */
  spent: boolean;
  sincePress: number;
  /** Seconds since the last tap that may count as a flash. */
  sinceFlash: number;
  /** Where the beam points, in radians: 0 is towards the island, π/2 is straight up. */
  aim: number;
}

export const newLantern = (): Lantern => ({ charge: LIGHT.full, dark: 0, shining: false, spent: false, sincePress: LIGHT.pause, sinceFlash: Number.POSITIVE_INFINITY, aim: -0.4 });

/** One step of the lantern. `free` is true in a harbour, where the light costs nothing; `fill` speeds its refill. Returns true when it lights again. */
export function stepLantern(lantern: Lantern, held: boolean, pressed: boolean, free: boolean, seconds: number, fill = 1): boolean {
  if (pressed) {
    lantern.sinceFlash = lantern.sincePress >= LIGHT.pause ? 0 : Number.POSITIVE_INFINITY;
    lantern.sincePress = 0;
  } else {
    lantern.sincePress += seconds;
    lantern.sinceFlash += seconds;
  }
  if (!held) lantern.spent = false;

  if (lantern.dark > 0) {
    lantern.shining = false;
    lantern.dark = Math.max(0, lantern.dark - seconds);
    return lantern.dark === 0;
  }
  lantern.shining = held && !lantern.spent && lantern.charge > 0;
  if (lantern.shining && !free) {
    lantern.charge = Math.max(0, lantern.charge - seconds);
    if (lantern.charge === 0) lantern.spent = true;
  } else if (!lantern.shining) {
    lantern.charge = Math.min(LIGHT.full, lantern.charge + (fill * seconds * LIGHT.full) / LIGHT.refill);
  }
  return false;
}

export const flashing = (lantern: Lantern): boolean => lantern.dark === 0 && lantern.sinceFlash <= LIGHT.flash && lantern.charge > 0.05;

export function putOut(lantern: Lantern): void {
  lantern.dark = LIGHT.dark;
  lantern.shining = false;
  lantern.sinceFlash = Number.POSITIVE_INFINITY;
}

export interface Point {
  x: number;
  y: number;
}

/** Whether something `radius` wide at `point` is inside a beam from `from`. `widen` forgives a looser aim. */
export function inBeam(from: Point, aim: number, point: Point, radius: number, widen = 1): boolean {
  const distance = Math.hypot(point.x - from.x, point.y - from.y);
  if (distance > LIGHT.range + radius) return false;
  const off = Math.abs(wrapAngle(Math.atan2(point.y - from.y, point.x - from.x) - aim));
  return off <= LIGHT.spread * widen + Math.asin(Math.min(1, radius / Math.max(distance, radius)));
}

/** Swings the beam towards `goal`, the short way round. */
export const swing = (aim: number, goal: number, seconds: number): number => wrapAngle(aim + towards(0, wrapAngle(goal - aim), LIGHT.turn * seconds));
