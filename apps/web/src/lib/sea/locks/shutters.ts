/** The first lock: five shutters to set to the lighthouse's own signal, each long or short. */

export const SHUTTERS = 5;

/** Seconds of a long and of a short flash, of the dark between two, and of the longer dark before it starts again. */
export const BLINK = { long: 0.9, short: 0.25, gap: 0.35, pause: 1.6 } as const;

export interface Shutters {
  kind: 'shutters';
  /** What the lamp above blinks: true is long. */
  signal: boolean[];
  set: boolean[];
}

export function newShutters(random: () => number): Shutters {
  const signal = Array.from({ length: SHUTTERS }, () => random() < 0.5);
  // A signal all alike is nothing to read.
  if (signal.every((long) => long === signal[0])) {
    const odd = Math.floor(random() * SHUTTERS);
    signal[odd] = !signal[odd];
  }
  // Two or three of them start wrong.
  const set = [...signal];
  const left = set.map((_, index) => index);
  const wrong = 2 + Math.floor(random() * 2);
  for (let i = 0; i < wrong; i += 1) {
    const [piece] = left.splice(Math.floor(random() * left.length), 1);
    set[piece!] = !set[piece!];
  }
  return { kind: 'shutters', signal, set };
}

export function turnShutter(lock: Shutters, piece: number): void {
  lock.set[piece] = !lock.set[piece];
}

/** The first shutter still wrong. */
export function nextShutter(lock: Shutters): number | null {
  const piece = lock.set.findIndex((long, index) => long !== lock.signal[index]);
  return piece < 0 ? null : piece;
}

/** How near it is to opening: the shutters already right. */
export const shutterScore = (lock: Shutters): number => lock.set.filter((long, index) => long === lock.signal[index]).length;

/** Whether the lamp is alight `time` seconds in. */
export function blinking(signal: readonly boolean[], time: number): boolean {
  const flashes = signal.map<number>((long) => (long ? BLINK.long : BLINK.short));
  const round = flashes.reduce((all, flash) => all + flash + BLINK.gap, BLINK.pause);
  let into = time % round;
  for (const flash of flashes) {
    if (into < flash) return true;
    into -= flash + BLINK.gap;
    if (into < 0) return false;
  }
  return false;
}
