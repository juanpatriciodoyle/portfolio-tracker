/**
 * The three puzzles on the way up the lighthouse, one to a floor, seen as one: pieces to choose and turn. The rules, the
 * looks and a click on the screen know them through these alone, so each puzzle keeps to its own file.
 */
import { newCandles, candlesDrag, candlesNext, candlesOpen, candlesPress, candlesScore, candlesTurn, candlesSetting, candlesWorking, candlesLayout, candlesFocus, candlesPieces, type Candles } from './candles';
import { newGears, gearsNext, gearsOpen, gearsPress, gearsScore, gearsTurn, gearsSetting, gearsWorking, gearsLayout, gearsFocus, gearsPieces, type Gears } from './gears';
import { newShutters, nextShutter, shutterScore, SHUTTERS, turnShutter, type Shutters } from './shutters';

export type Lock = Shutters | Gears | Candles;
export type LockKind = Lock['kind'];

/** A piece and which way to turn it. */
export interface Turn {
  piece: number;
  way: 1 | -1;
}

/** No lock has more pieces than this, nor a layout longer than this. */
export const PIECES = 16;
export const LAYOUT = 48;

/** The lock that waits on each floor, from the bottom. */
const FLOORS = [newShutters, newGears, newCandles] as const;

export const newLock = (floor: number, random: () => number): Lock => FLOORS[Math.min(floor, FLOORS.length - 1)]!(random);

export const piecesOf = (lock: Lock): number => (lock.kind === 'shutters' ? SHUTTERS : lock.kind === 'gears' ? gearsPieces(lock) : candlesPieces(lock));

/** A click, or up and down on the chosen piece: true if that changed anything. */
export function turnPiece(lock: Lock, turn: Turn): boolean {
  if (lock.kind === 'gears') return gearsTurn(lock, turn);
  if (lock.kind === 'candles') return candlesTurn(lock, turn);
  turnShutter(lock, turn.piece);
  return true;
}

/** What the arrows do: `across` for left and right, `up` for up and down. */
export function press(lock: Lock, chosen: number, across: -1 | 0 | 1, up: -1 | 0 | 1): { chosen: number; turned: boolean } {
  if (lock.kind === 'gears') return gearsPress(lock, chosen, across, up);
  if (lock.kind === 'candles') return candlesPress(lock, across, up);
  const next = across === 0 ? chosen : (chosen + across + SHUTTERS) % SHUTTERS;
  if (up !== 0) turnShutter(lock, next);
  return { chosen: next, turned: up !== 0 };
}

/** The pointer held over a piece: true if that changed anything. */
export const drag = (lock: Lock, piece: number): boolean => (lock.kind === 'candles' ? candlesDrag(lock, piece) : false);

export function isOpen(lock: Lock): boolean {
  if (lock.kind === 'shutters') return nextShutter(lock) === null;
  return lock.kind === 'gears' ? gearsOpen(lock) : candlesOpen(lock);
}

/** The turn to make next: what glimmers for someone who is stuck. */
export function nextTurn(lock: Lock): Turn | null {
  if (lock.kind === 'gears') return gearsNext(lock);
  if (lock.kind === 'candles') return candlesNext(lock);
  const piece = nextShutter(lock);
  return piece === null ? null : { piece, way: 1 };
}

/** How near the lock is to opening; only its rise means anything. */
export const scoreOf = (lock: Lock): number => (lock.kind === 'shutters' ? shutterScore(lock) : lock.kind === 'gears' ? gearsScore(lock) : candlesScore(lock));

/** What piece `piece` springs to on the drawing, given where it is (`from`). */
export const settingOf = (lock: Lock, piece: number, from: number): number => (lock.kind === 'shutters' ? (lock.set[piece] ? 1 : 0) : lock.kind === 'gears' ? gearsSetting(lock, piece) : candlesSetting(lock, piece, from));

/** 1 while piece `piece` works: a gear turning, a candle alight. */
export const workingOf = (lock: Lock, piece: number): number => (lock.kind === 'shutters' ? 0 : lock.kind === 'gears' ? gearsWorking(lock, piece) : candlesWorking(lock, piece));

/** `LAYOUT` numbers that stay as they are while the lock is up: where its pieces lie, what never changes. */
export function layoutOf(lock: Lock): number[] {
  const own = lock.kind === 'gears' ? gearsLayout(lock) : lock.kind === 'candles' ? candlesLayout(lock) : [];
  return Array.from({ length: LAYOUT }, (_, index) => own[index] ?? 0);
}

/** Where on the panel, in its own metres from its middle, the chosen piece or the flame is. */
export const focusOf = (lock: Lock, chosen: number): { x: number; y: number } => (lock.kind === 'gears' ? gearsFocus(lock, chosen) : lock.kind === 'candles' ? candlesFocus(lock) : { x: 0, y: 0 });
