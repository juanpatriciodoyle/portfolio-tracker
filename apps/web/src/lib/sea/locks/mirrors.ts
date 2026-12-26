/**
 * The third lock: a square of small mirrors, each leaning one way or the other. The flame comes up into one column and
 * must leave by the top under the lens.
 */

export const GRID = 4;

export interface Mirrors {
  kind: 'mirrors';
  /** Row by row from the bottom: true leans as `/`, false as `\`. */
  leaning: boolean[];
  /** The column the light comes up into, and the one under the lens. */
  from: number;
  to: number;
  /** One setting that brings the light to the lens, for the glimmer. */
  answer: boolean[];
}

export interface Beam {
  /** The squares the light crosses, in order. */
  path: number[];
  /** Where it leaves the square of mirrors: a row or column of `GRID` or -1 says by which side. */
  exit: { x: number; y: number };
  /** It reaches the lens. */
  lit: boolean;
}

export function trace(lock: Pick<Mirrors, 'from' | 'to'>, leaning: readonly boolean[]): Beam {
  const path: number[] = [];
  let [x, y, dx, dy] = [lock.from, 0, 0, 1];
  // A path that comes in from outside can never close on itself; the bound only guards against a broken lock.
  while (x >= 0 && x < GRID && y >= 0 && y < GRID && path.length <= 2 * GRID * GRID) {
    const cell = y * GRID + x;
    path.push(cell);
    [dx, dy] = leaning[cell] ? [dy, dx] : [-dy, -dx];
    x += dx;
    y += dy;
  }
  return { path, exit: { x, y }, lit: y === GRID && x === lock.to };
}

export function newMirrors(random: () => number): Mirrors {
  for (;;) {
    const answer = Array.from({ length: GRID * GRID }, () => random() < 0.5);
    const [from, to] = [Math.floor(random() * GRID), Math.floor(random() * GRID)];
    const way = trace({ from, to }, answer);
    const crossed = [...new Set(way.path)];
    if (!way.lit || crossed.length < 6) continue;
    // Three to five of the mirrors on the way start turned.
    const leaning = [...answer];
    const wrong = 3 + Math.floor(random() * 3);
    for (let i = 0; i < wrong && crossed.length > 0; i += 1) {
      const [cell] = crossed.splice(Math.floor(random() * crossed.length), 1);
      leaning[cell!] = !leaning[cell!];
    }
    if (trace({ from, to }, leaning).lit) continue;
    return { kind: 'mirrors', leaning, from, to, answer };
  }
}

export function turnMirror(lock: Mirrors, cell: number): void {
  lock.leaning[cell] = !lock.leaning[cell];
}

/** The first mirror on the way to the lens that leans the wrong way. */
export function nextMirror(lock: Mirrors): number | null {
  const cell = trace(lock, lock.answer).path.find((each) => lock.leaning[each] !== lock.answer[each]);
  return cell ?? null;
}

/** How near it is to opening: how far along the way the light gets. */
export function mirrorScore(lock: Mirrors): number {
  const way = trace(lock, lock.answer).path;
  const wrong = way.findIndex((cell) => lock.leaning[cell] !== lock.answer[cell]);
  return wrong < 0 ? way.length : wrong;
}
