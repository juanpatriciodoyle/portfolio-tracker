/**
 * The shape of the boat's hull, in its own metres: x towards the bow, the water at y = 0, +z to starboard. The drawing
 * builds the planks from these numbers and the rules keep everything else outside them.
 */
export const HULL = { half: 2.25 } as const;

/** Half the width of the hull, `s` from stern (-1) to bow (1). */
export const halfBeam = (s: number): number => 0.86 * (1 - Math.max(0, s) ** 2.4) * (1 - 0.34 * Math.max(0, -s) ** 3);
/** The height of the gunwale. */
export const sheer = (s: number): number => 0.44 + 0.3 * Math.max(0, s) ** 2.4 + 0.12 * Math.max(0, -s) ** 2;
/** The height of the keel. */
export const keel = (s: number): number => -0.44 + 0.62 * Math.max(0, (s - 0.55) / 0.45) ** 2.2 + 0.18 * Math.max(0, (-s - 0.6) / 0.4) ** 2;

/** A point of the hull: `s` from stern to bow, `t` from one gunwale (-1) under the keel to the other (1). */
export function skin(s: number, t: number): [number, number, number] {
  const around = (Math.abs(t) * Math.PI) / 2;
  const y = keel(s) + (sheer(s) - keel(s)) * (1 - Math.cos(around)) ** 0.85;
  const z = Math.sign(t) * halfBeam(s) * Math.sin(around) ** 0.72;
  const rake = 0.3 * Math.max(0, s) ** 3 * ((y - keel(s)) / Math.max(0.01, sheer(s) - keel(s)));
  return [HULL.half * s + rake, y, z];
}

/** Where the boat is drawn: on the water at `x`, `y`, pitched, turned about its mast and heeled. */
export interface BoatFrame {
  x: number;
  y: number;
  tilt: number;
  yaw: number;
  roll: number;
}

export interface Spot {
  x: number;
  y: number;
  z: number;
}

/** A place in the boat, as a place in the world. */
export function boatToWorld(boat: BoatFrame, x: number, y: number, z: number): Spot {
  const up = y * Math.cos(boat.roll) - z * Math.sin(boat.roll);
  const side = y * Math.sin(boat.roll) + z * Math.cos(boat.roll);
  const along = x * Math.cos(boat.yaw) + side * Math.sin(boat.yaw);
  const across = -x * Math.sin(boat.yaw) + side * Math.cos(boat.yaw);
  return { x: boat.x + along * Math.cos(boat.tilt) - up * Math.sin(boat.tilt), y: boat.y + along * Math.sin(boat.tilt) + up * Math.cos(boat.tilt), z: across };
}

/** A place in the world, as a place in the boat: the way back. */
export function worldToBoat(boat: BoatFrame, x: number, y: number, z: number): Spot {
  const [dx, dy] = [x - boat.x, y - boat.y];
  const along = dx * Math.cos(boat.tilt) + dy * Math.sin(boat.tilt);
  const up = -dx * Math.sin(boat.tilt) + dy * Math.cos(boat.tilt);
  const side = along * Math.sin(boat.yaw) + z * Math.cos(boat.yaw);
  return { x: along * Math.cos(boat.yaw) - z * Math.sin(boat.yaw), y: up * Math.cos(boat.roll) + side * Math.sin(boat.roll), z: -up * Math.sin(boat.roll) + side * Math.cos(boat.roll) };
}

/** Whether a ball of `radius` at a point of the boat reaches into the hull, below its gunwales. */
export function insideHull(x: number, y: number, z: number, radius = 0): boolean {
  const s = x / HULL.half;
  if (Math.abs(s) > 1 + radius / HULL.half) return false;
  const at = Math.max(-1, Math.min(1, s));
  if (y - radius >= sheer(at) || y + radius <= keel(at)) return false;
  // The hull widens with height, so the ball touches it soonest at the highest point it shares with it. The width at
  // that height is the cross section of `skin`, inverted.
  const up = Math.max(0, Math.min(1, (Math.min(y + radius, sheer(at)) - keel(at)) / (sheer(at) - keel(at))));
  const width = halfBeam(at) * Math.sin(Math.acos(1 - up ** (1 / 0.85))) ** 0.72;
  return Math.abs(z) - radius < width;
}
