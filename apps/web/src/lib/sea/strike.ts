/**
 * How the shark comes to bite: up out of the deep beside the hull, on our side, its head leaning over the gunwale for
 * the man's forearm, and back down the way it came. Its body never enters the boat. Pure: it says where the shark is
 * drawn at each moment; whether the bite lands is the rules' business.
 */
import { boatToWorld, worldToBoat, type BoatFrame, type Spot } from './hull';
import { clamp, lerp, smooth, wrapAngle } from './math';

/**
 * The shark's body as balls along it, for keeping it out of the hull. Its own metres: the head at the origin, the nose
 * towards +x.
 */
export const SHARK_BODY = [
  { x: 0.74, y: -0.03, z: 0, r: 0.1 },
  { x: 0.42, y: -0.03, z: 0, r: 0.22 },
  { x: 0, y: 0, z: 0, r: 0.36 },
  { x: -0.45, y: 0.02, z: 0, r: 0.44 },
  { x: -0.9, y: 0.02, z: 0, r: 0.46 },
  { x: -1.35, y: 0.02, z: 0, r: 0.4 },
  { x: -1.9, y: 0.02, z: 0, r: 0.28 },
  { x: -2.6, y: 0.02, z: 0, r: 0.14 },
  // The fins that stick out: the two pectorals and the tip of the dorsal.
  { x: -1.15, y: -0.78, z: 0.88, r: 0.05 },
  { x: -1.15, y: -0.78, z: -0.88, r: 0.05 },
  { x: -1.14, y: 1.06, z: 0, r: 0.05 },
] as const;

/** The point between the jaws, in the shark's own metres. */
const GRIP = { x: 0.45, y: -0.18 } as const;

export interface SharkPlace extends Spot {
  yaw: number;
  pitch: number;
  roll: number;
  jaw: number;
}

/** The turn it is drawn with, as the model applies it: about its length, about the upright and nose up or down. */
export const sharkTurn = (yaw: number, pitch: number, roll: number): { about: number; upright: number; nose: number } => ({
  about: roll * Math.cos(yaw),
  // Turned a touch towards us, so that the sweep of the tail can be seen.
  upright: yaw - 0.24 * Math.cos(yaw),
  nose: pitch,
});

/** A point of the shark, in the world. */
export function sharkPoint(shark: SharkPlace, x: number, y: number, z: number): Spot {
  const { about, upright, nose } = sharkTurn(shark.yaw, shark.pitch, shark.roll);
  // Rolled first, then lifted by the nose, then turned.
  const ry = y * Math.cos(about) - z * Math.sin(about);
  const rz = y * Math.sin(about) + z * Math.cos(about);
  const px = x * Math.cos(nose) - ry * Math.sin(nose);
  const py = x * Math.sin(nose) + ry * Math.cos(nose);
  return { x: shark.x + px * Math.cos(upright) + rz * Math.sin(upright), y: shark.y + py, z: shark.z - px * Math.sin(upright) + rz * Math.cos(upright) };
}

/** Where its head must be for its jaws to close on `at`. */
function headFor(at: Spot, shark: Omit<SharkPlace, keyof Spot>): Spot {
  const grip = sharkPoint({ ...shark, x: 0, y: 0, z: 0 }, GRIP.x, GRIP.y, 0);
  return { x: at.x - grip.x, y: at.y - grip.y, z: at.z - grip.z };
}

/** How far out from the middle of the boat it comes up, clear of the planks. */
const BESIDE = 1.75;
/** The end of the rise, after which the head leans in over the rail. */
const LEAN_AT = 0.9;
/** How it is reared up, rolled and turned in towards the boat as its jaws close. */
const BITING = { pitch: 0.82, roll: -0.8, turn: 0.92 } as const;
/** Where the man's arm is expected over the gunwale, in the boat's metres as if it faced the island. */
export const RAIL = { x: -0.12, y: 0.86, z: 1 } as const;

export interface Strike {
  /** Where it was when it set off: its place in the boat's metres, and how it was turned. */
  from: SharkPlace;
  /** 1 if the boat faced the island as it set off, -1 if it faced home: our side of the boat is this one. */
  near: 1 | -1;
  /** Which way along the sea it comes from. */
  side: 1 | -1;
}

export const newStrike = (boat: BoatFrame, shark: SharkPlace, side: 1 | -1): Strike => ({
  from: { ...shark, ...worldToBoat(boat, shark.x, shark.y, shark.z) },
  near: Math.cos(boat.yaw) >= 0 ? 1 : -1,
  side,
});

/** How far the boat has turned since a strike set off: the shark turns with it. */
const turned = (boat: BoatFrame, strike: Strike): number => wrapAngle(boat.yaw - (strike.near === 1 ? 0 : Math.PI));

const way = (from: number, to: number, part: number): number => from + wrapAngle(to - from) * part;

/**
 * Where it is `part` of the way through its rise (0 to 1). `boat` lies on the water; `air` is how high a hop has lifted
 * it. `arm` is where the man's arm really is, and `hold` how far the jaws have gone over from where they expected it.
 */
export function strikeAt(strike: Strike, part: number, boat: BoatFrame, air = 0, arm: Spot | null = null, hold = 0): SharkPlace {
  const { from, near, side } = strike;
  const spin = turned(boat, strike);
  const profile = side === 1 ? Math.PI : 0;
  // Over the rail it turns in towards the boat.
  const inward = side === 1 ? Math.PI - BITING.turn : BITING.turn;
  const over = smooth(LEAN_AT - 0.06, 1, part);
  const yaw = way(way(from.yaw, profile + spin, smooth(0, 0.6, part)), inward + spin, smooth(0.6, 0.98, part));
  // Over the rail it stays reared up, its body still in the sea.
  const pitch = lerp(lerp(from.pitch, 1.15, smooth(0.25, 0.7, part)), BITING.pitch, over);
  // Rolled so that the fin on the boat's side drops under the keel rather than into the planks.
  const roll = lerp(lerp(from.roll, -0.5, smooth(0.4, 0.75, part)), BITING.roll, over);
  const jaw = smooth(0.38, 0.64, part);

  const expected = boatToWorld(boat, near * RAIL.x, RAIL.y, near * RAIL.z);
  // They close on the arm where it is held out, but never further in than the rail: the head stays out of the boat.
  let taken = expected;
  if (arm) {
    const local = worldToBoat(boat, arm.x, arm.y, arm.z);
    taken = boatToWorld(boat, local.x, local.y, near * Math.max(near * local.z, RAIL.z - 0.04));
  }
  const grip = { x: lerp(expected.x, taken.x, hold), y: lerp(expected.y, taken.y, hold), z: lerp(expected.z, taken.z, hold) };
  const end = worldToBoat(boat, ...spotOf(headFor(grip, { yaw: inward + spin, pitch: BITING.pitch, roll: BITING.roll, jaw: 1 })));

  // Across first, while still far below; then up, outside the planks; and only above the rail, in over it. When the
  // hull leaps, it stays outside, unless its jaws already hold the man.
  const out = near * BESIDE;
  const leaning = smooth(LEAN_AT, 1, part) * (1 - smooth(0, 0.35, air) * (1 - hold));
  const z = lerp(lerp(from.z, out, smooth(0, 0.55, part)), end.z, leaning);
  const x = lerp(from.x, end.x, smooth(0, 0.85, part));
  const y = lerp(from.y, end.y, Math.min(1, part / (LEAN_AT + 0.04)) ** 2);
  return { ...boatToWorld(boat, x, y, z), yaw, pitch, roll, jaw };
}

const spotOf = (spot: Spot): [number, number, number] => [spot.x, spot.y, spot.z];

/**
 * Falling back, `seconds` after the jaws shut: out from the hull first, then down, nose first.
 */
export function releaseAt(at: SharkPlace, seconds: number, side: 1 | -1, near: 1 | -1, boat: BoatFrame): SharkPlace {
  const start = worldToBoat(boat, at.x, at.y, at.z);
  const z = lerp(start.z, near * (BESIDE + 0.3), smooth(0, 0.22, seconds));
  const out = boatToWorld(boat, start.x, start.y, z);
  const fall = Math.max(-4, 1.4 * seconds - 4.5 * seconds * seconds);
  const profile = (side === 1 ? Math.PI : 0) + wrapAngle(boat.yaw - (near === 1 ? 0 : Math.PI));
  return {
    x: out.x + side * 1.8 * seconds,
    y: out.y + fall,
    z: out.z,
    yaw: way(at.yaw, profile, smooth(0.15, 0.7, seconds)),
    // Once it is clear of the planks it goes down nose first.
    pitch: lerp(at.pitch, -0.75, smooth(0.3, 0.8, seconds)),
    roll: lerp(at.roll, -0.45, smooth(0, 0.4, seconds)),
    jaw: at.jaw * (1 - smooth(0.05, 0.3, seconds)),
  };
}

/** The point between its jaws, in the world. */
export const gripOf = (shark: SharkPlace): Spot => sharkPoint(shark, GRIP.x, GRIP.y, 0);

/** The lean of the boat under the weight of a shark at its rail: our side goes down, whichever way the boat faces. */
export const heelOf = (yaw: number, weight: number): number => (Math.cos(yaw) >= 0 ? 1 : -1) * clamp(weight, 0, 1) * 0.2;
