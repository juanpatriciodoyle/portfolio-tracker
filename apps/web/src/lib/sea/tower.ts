/**
 * The inside of the lighthouse: the stair that winds up its back wall past three floors to the lamp, and the lock that
 * hangs before him on each floor. In world metres, as the rules, the drawing and a click on the screen all read them.
 */
import { GRID } from './locks/mirrors';
import { piecesOf, type Lock, type Turn } from './locks/lock';
import { SHUTTERS } from './locks/shutters';
import { RINGS } from './locks/rings';
import { clamp, lerp } from './math';
import { PLACES, ROCK } from './world';

/** Where the tower stands, how high its floor and its gallery are, and how wide it is at each. */
export const TOWER = { z: -1.15, base: ROCK + 0.5, gallery: 8.15, foot: 1.42, head: 0.98 } as const;
export const LAMP_HEIGHT = TOWER.gallery + 0.75;
export const FLOORS = 3;
/** The height of one floor, and the steps of the flight that climbs it. */
export const RISE = (TOWER.gallery - TOWER.base) / FLOORS;
export const STEPS = 12;
/** How far behind the middle of the tower the stair runs. */
const BACK = 0.45;

export const towerRadius = (y: number): number => lerp(TOWER.foot, TOWER.head, clamp((y - TOWER.base) / (TOWER.gallery - TOWER.base), 0, 1));
export const floorY = (floor: number): number => TOWER.base + floor * RISE;
/** How far out from the middle each flight ends, at that height. */
export const stairRadius = (y: number): number => towerRadius(y) - 0.42;

/** A step of it: how high, the hand rail above it, and how many there are in all. */
export const STAIR = { rise: RISE / STEPS, rail: 0.66, steps: FLOORS * STEPS } as const;

/** A place to stand and the way to face there, as the figures turn: 0 towards the island, π/2 away from us. */
export interface Place {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** Where a flight starts and ends, from the middle of the tower: up to the right, then back to the left, and so on. */
function flightEnds(flight: number): [number, number] {
  const way = flight % 2 ? -1 : 1;
  return [-way * stairRadius(floorY(flight)), way * stairRadius(floorY(flight + 1))];
}

/** How far along each step of a flight goes. */
export function flightRun(flight: number): number {
  const [from, to] = flightEnds(flight);
  return Math.abs(to - from) / STEPS;
}

/** A place on the stair `height` floors up from its foot, facing up it: always side on to us, so he is never hidden by it. */
export function stairAt(height: number): Place {
  const flight = clamp(Math.floor(height), 0, FLOORS - 1);
  const [from, to] = flightEnds(flight);
  return { x: PLACES.lighthouse + lerp(from, to, height - flight), y: floorY(height), z: TOWER.z - BACK, yaw: to > from ? 0 : Math.PI };
}

/** At the top he steps out of the lamp room: where he stands on the gallery, out from its middle and up on its floor. */
export const GALLERY_SPOT = { out: 1.08, up: 0.11 } as const;

/** The panel a lock is mounted on: how far above its floor its middle hangs, and how wide and tall it is. */
export const PANEL = { above: 1.15, z: TOWER.z + 0.4, size: 1.04 } as const;
export const panelY = (floor: number): number => floorY(floor) + PANEL.above;

export const SHUTTER = { apart: 0.205, y: -0.12, width: 0.15, height: 0.4, lamp: 0.36 } as const;
export const shutterX = (piece: number): number => (piece - (SHUTTERS - 1) / 2) * SHUTTER.apart;
/** The radius of each ring, the first the largest. */
export const RING_RADII = [0.48, 0.355, 0.23] as const;
export const MIRROR = { cell: 0.23 } as const;
export const mirrorX = (column: number): number => (column - (GRID - 1) / 2) * MIRROR.cell;
export const mirrorY = (row: number): number => (row - (GRID - 1) / 2) * MIRROR.cell;

/** What a click `dx` across and `dy` up from the middle of the panel turns, if anything. */
export function pieceAt(kind: Lock['kind'], dx: number, dy: number): Turn | null {
  if (kind === 'shutters') {
    const piece = Math.round(dx / SHUTTER.apart + (SHUTTERS - 1) / 2);
    return piece >= 0 && piece < piecesOf(kind) && Math.abs(dy - SHUTTER.y) < SHUTTER.height / 2 + 0.08 ? { piece, way: 1 } : null;
  }
  if (kind === 'rings') {
    const out = Math.hypot(dx, dy);
    const piece = RING_RADII.findIndex((radius) => Math.abs(out - radius) < (RING_RADII[0] - RING_RADII[1]) / 2);
    // A ring turns towards the side it is clicked on: the right half with the clock, the left against it.
    return piece >= 0 && piece < RINGS ? { piece, way: dx < 0 ? -1 : 1 } : null;
  }
  const column = Math.round(dx / MIRROR.cell + (GRID - 1) / 2);
  const row = Math.round(dy / MIRROR.cell + (GRID - 1) / 2);
  return column >= 0 && column < GRID && row >= 0 && row < GRID ? { piece: row * GRID + column, way: 1 } : null;
}
