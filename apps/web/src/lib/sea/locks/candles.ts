/**
 * The third lock: candles on a square of four by four places. A flame starts at one and goes from candle to candle beside
 * it, lighting each once, and going back puts out the one it leaves. With every candle alight the lamp catches. It is the
 * idea of LinkedIn's "Zip".
 */
import type { Turn } from './lock';

/** The square the candles stand on: places across, and the metres from one to the next on the panel. */
export const CANDLE = { across: 4, cell: 0.23 } as const;

/** How many candles, the most ways through them and the fewest dead ends: some thought, not much. */
const MAKE = { fewest: 12, most: 14, ways: 8, traps: 8 } as const;

/** One place left, right, below and above. */
const SIDES = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;
type Side = readonly [number, number];

/** How far apart the settings are that say which side the flame came from: close, so that nothing jumps. */
const TRAIL = 0.25;

export interface Candles {
  kind: 'candles';
  /** The place of each candle, counted row by row from the bottom left. The first is where the flame starts. */
  places: number[];
  /** The candles alight, in the order the flame lit them: it stands at the last. */
  path: number[];
}

/** The place one step that way, if the square has one. */
function beside(place: number, [dx, dy]: Side): number | null {
  const [x, y] = [(place % CANDLE.across) + dx, Math.floor(place / CANDLE.across) + dy];
  return x >= 0 && x < CANDLE.across && y >= 0 && y < CANDLE.across ? y * CANDLE.across + x : null;
}

/** The candle one step that way from candle `piece`, if one stands there. */
function candleBeside(lock: Candles, piece: number, side: Side): number | null {
  const place = beside(lock.places[piece]!, side);
  const found = place === null ? -1 : lock.places.indexOf(place);
  return found < 0 ? null : found;
}

/**
 * Follows every way the flame could still go from the end of `path`: `full` hears each that lights them all, until it
 * says to stop, and `end` each dead end.
 */
function explore(lock: Candles, path: number[], full: (way: readonly number[]) => boolean, end?: () => void): boolean {
  if (path.length === lock.places.length) return full(path);
  let onward = false;
  for (const side of SIDES) {
    const next = candleBeside(lock, path.at(-1)!, side);
    if (next === null || path.includes(next)) continue;
    onward = true;
    path.push(next);
    const stop = explore(lock, path, full, end);
    path.pop();
    if (stop) return true;
  }
  if (!onward) end?.();
  return false;
}

/** The candles still to light, in an order that lights them all from the end of `path`, if the flame has not shut itself out. */
function finish(lock: Candles, path: readonly number[]): number[] | null {
  let rest: number[] | null = null;
  explore(lock, [...path], (way) => {
    rest = way.slice(path.length);
    return true;
  });
  return rest;
}

/** A walk of so many places that never crosses itself, or null if it shut itself in first. */
function ramble(length: number, random: () => number): number[] | null {
  const way = [Math.floor(random() * CANDLE.across ** 2)];
  while (way.length < length) {
    const free = SIDES.map((side) => beside(way.at(-1)!, side)).filter((place): place is number => place !== null && !way.includes(place));
    if (free.length === 0) return null;
    way.push(free[Math.floor(random() * free.length)]!);
  }
  return way;
}

export function newCandles(random: () => number): Candles {
  for (;;) {
    const way = ramble(MAKE.fewest + Math.floor(random() * (MAKE.most - MAKE.fewest + 1)), random);
    if (!way) continue;
    // Listed by where they stand, the first apart: the order says nothing of the way through.
    const [start, ...others] = way;
    const lock: Candles = { kind: 'candles', places: [start!, ...others.sort((a, b) => a - b)], path: [0] };
    let ways = 0;
    let traps = 0;
    explore(
      lock,
      [0],
      () => (ways += 1) > MAKE.ways,
      () => (traps += 1),
    );
    if (ways <= MAKE.ways && traps >= MAKE.traps) return lock;
  }
}

export const candlesPieces = (lock: Candles): number => lock.places.length;

const flame = (lock: Candles): number => lock.path.at(-1)!;

/**
 * Takes the flame to `piece`: on to an unlit candle beside it, or back to the one it came from, putting out the one it
 * leaves. With `far`, back to any candle alight, putting out all that were lit after it.
 */
function move(lock: Candles, piece: number, far: boolean): boolean {
  const at = lock.path.indexOf(piece);
  if (at >= 0) {
    if (at === lock.path.length - 1 || (!far && at < lock.path.length - 2)) return false;
    lock.path.length = at + 1;
    return true;
  }
  if (!SIDES.some((side) => candleBeside(lock, flame(lock), side) === piece)) return false;
  lock.path.push(piece);
  return true;
}

/** A click: true if the flame went anywhere. */
export const candlesTurn = (lock: Candles, { piece }: Turn): boolean => move(lock, piece, true);

/** The held pointer takes it one candle at a time. */
export const candlesDrag = (lock: Candles, piece: number): boolean => move(lock, piece, false);

/** The arrows take it to the candle that way; the piece chosen is wherever it then stands. */
export function candlesPress(lock: Candles, across: -1 | 0 | 1, up: -1 | 0 | 1): { chosen: number; turned: boolean } {
  let turned = false;
  for (const side of [[across, 0], [0, up]] as const) {
    const next = side[0] === 0 && side[1] === 0 ? null : candleBeside(lock, flame(lock), side);
    if (next !== null && move(lock, next, false)) turned = true;
  }
  return { chosen: flame(lock), turned };
}

export const candlesOpen = (lock: Candles): boolean => lock.path.length === lock.places.length;

/** The next candle on a way that lights them all, or the one to go back to when there is none. */
export function candlesNext(lock: Candles): Turn | null {
  if (candlesOpen(lock)) return null;
  const rest = finish(lock, lock.path);
  return { piece: rest ? rest[0]! : lock.path.at(-2)!, way: 1 };
}

/** How near it is to opening: the candles alight that still lead to all of them. Past a wrong turn it rises no more. */
export function candlesScore(lock: Candles): number {
  let good = lock.path.length;
  while (good > 1 && !finish(lock, lock.path.slice(0, good))) good -= 1;
  return good;
}

/**
 * What a candle springs to on the drawing, from which the flame's trail is drawn: 0 never lit, 1 the first, and 1.25 to 2
 * by the side the flame came from. Put out, it stays where it is (`from`), so that its trail goes back the way it came.
 */
export function candlesSetting(lock: Candles, piece: number, from: number): number {
  const at = lock.path.indexOf(piece);
  if (at <= 0) return at === 0 ? 1 : from;
  const before = lock.path[at - 1]!;
  return 1 + (SIDES.findIndex((side) => candleBeside(lock, piece, side) === before) + 1) * TRAIL;
}

/** The place the flame came from to a candle on `place` that is set to `setting`, once it has settled on one. */
export function cameFrom(place: number, setting: number): number | null {
  const step = Math.round((setting - 1) / TRAIL);
  const side = SIDES[step - 1];
  return side && Math.abs(setting - 1 - step * TRAIL) < TRAIL / 3 ? beside(place, side) : null;
}

export const candlesWorking = (lock: Candles, piece: number): number => (lock.path.includes(piece) ? 1 : 0);

/** How many candles, then the place of each. */
export const candlesLayout = (lock: Candles): number[] => [lock.places.length, ...lock.places];

/** Where a place is on the panel, in metres from its middle. */
export const candleSpot = (place: number): { x: number; y: number } => ({
  x: ((place % CANDLE.across) - (CANDLE.across - 1) / 2) * CANDLE.cell,
  y: (Math.floor(place / CANDLE.across) - (CANDLE.across - 1) / 2) * CANDLE.cell,
});

/** Where the flame stands on the panel. */
export const candlesFocus = (lock: Candles): { x: number; y: number } => candleSpot(lock.places[flame(lock)]!);

/** The candle under a point of the panel: round each, so that a drag from one to the next does not clip a third. */
export function candleAt(lock: Candles, x: number, y: number): number | null {
  const found = lock.places.findIndex((place) => {
    const at = candleSpot(place);
    return Math.hypot(x - at.x, y - at.y) < CANDLE.cell / 2;
  });
  return found < 0 ? null : found;
}
