/**
 * The second lock: three brass rings, each with a gap. Turning one drags others, differently every time. It opens with
 * every gap at the top, where the light can pass.
 */

export const RINGS = 3;
/** The places round a ring where its gap can stop: 0 is the top. */
export const STOPS = 6;

export interface Rings {
  kind: 'rings';
  at: number[];
  /** `drags[i][j]`: how far ring j moves when ring i is turned one stop. */
  drags: number[][];
}

const round = (stop: number) => ((stop % STOPS) + STOPS) % STOPS;
const code = (at: readonly number[]) => at.reduce((sum, stop, ring) => sum + stop * STOPS ** ring, 0);
const decode = (setting: number) => Array.from({ length: RINGS }, (_, ring) => Math.floor(setting / STOPS ** ring) % STOPS);
const turned = (at: readonly number[], drags: number[][], ring: number, way: 1 | -1) => at.map((stop, other) => round(stop + way * drags[ring]![other]!));

/** The fewest turns between the open setting and every setting that can be reached from it. A turn undoes a turn. */
function distances(drags: number[][]): Map<number, number> {
  const open = Array.from({ length: RINGS }, () => 0);
  const found = new Map([[code(open), 0]]);
  const queue = [open];
  for (let i = 0; i < queue.length; i += 1) {
    const at = queue[i]!;
    for (let ring = 0; ring < RINGS; ring += 1) {
      for (const way of [1, -1] as const) {
        const next = turned(at, drags, ring, way);
        if (found.has(code(next))) continue;
        found.set(code(next), found.get(code(at))! + 1);
        queue.push(next);
      }
    }
  }
  return found;
}

export function newRings(random: () => number): Rings {
  for (;;) {
    const drags = Array.from({ length: RINGS }, (_, ring) => Array.from({ length: RINGS }, (_, other) => (ring === other ? 1 : Math.floor(random() * 3) - 1)));
    // Every ring drags another.
    if (drags.some((row, ring) => row.every((drag, other) => ring === other || drag === 0))) continue;
    // Never fewer than four turns from open, so that it is worth thinking about.
    const far = [...distances(drags)].filter(([, turns]) => turns >= 4);
    if (far.length === 0) continue;
    const [setting] = far[Math.floor(random() * far.length)]!;
    return { kind: 'rings', at: decode(setting), drags };
  }
}

export function turnRing(lock: Rings, ring: number, way: 1 | -1): void {
  lock.at = turned(lock.at, lock.drags, ring, way);
}

/** A turn that brings it one nearer to open. */
export function nextRing(lock: Rings): { piece: number; way: 1 | -1 } | null {
  const left = distances(lock.drags);
  const now = left.get(code(lock.at)) ?? 0;
  for (let ring = 0; ring < RINGS; ring += 1) {
    for (const way of [1, -1] as const) if (left.get(code(turned(lock.at, lock.drags, ring, way))) === now - 1) return { piece: ring, way };
  }
  return null;
}

/** How near it is to opening: the fewer the turns still needed, the higher. */
export const ringScore = (lock: Rings): number => -(distances(lock.drags).get(code(lock.at)) ?? STOPS ** RINGS);
