/** The three locks on the way up the lighthouse, one to a floor, seen as one: pieces to choose and turn. */
import { GRID, newMirrors, mirrorScore, nextMirror, trace, turnMirror, type Mirrors } from './mirrors';
import { newRings, nextRing, ringScore, RINGS, turnRing, type Rings } from './rings';
import { newShutters, nextShutter, shutterScore, SHUTTERS, turnShutter, type Shutters } from './shutters';

export type Lock = Shutters | Rings | Mirrors;

/** A piece and which way to turn it. */
export interface Turn {
  piece: number;
  way: 1 | -1;
}

/** The lock that waits on each floor, from the bottom. */
const FLOORS = [newShutters, newRings, newMirrors] as const;

export const newLock = (floor: number, random: () => number): Lock => FLOORS[Math.min(floor, FLOORS.length - 1)]!(random);

export const piecesOf = (kind: Lock['kind']): number => (kind === 'shutters' ? SHUTTERS : kind === 'rings' ? RINGS : GRID * GRID);

export function turnPiece(lock: Lock, { piece, way }: Turn): void {
  if (lock.kind === 'shutters') turnShutter(lock, piece);
  else if (lock.kind === 'rings') turnRing(lock, piece, way);
  else turnMirror(lock, piece);
}

export function isOpen(lock: Lock): boolean {
  if (lock.kind === 'shutters') return nextShutter(lock) === null;
  if (lock.kind === 'rings') return lock.at.every((stop) => stop === 0);
  return trace(lock, lock.leaning).lit;
}

/** The turn to make next: what glimmers for someone who is stuck. */
export function nextTurn(lock: Lock): Turn | null {
  if (lock.kind === 'rings') return nextRing(lock);
  const piece = lock.kind === 'shutters' ? nextShutter(lock) : nextMirror(lock);
  return piece === null ? null : { piece, way: 1 };
}

/** How near the lock is to opening; only its rise means anything. */
export const scoreOf = (lock: Lock): number => (lock.kind === 'shutters' ? shutterScore(lock) : lock.kind === 'rings' ? ringScore(lock) : mirrorScore(lock));
