/** What a danger of the sea knows of the boat going by it, and the shapes they share. */
export interface Passing {
  /** The boat's place a step ago, and now. */
  was: number;
  x: number;
  vx: number;
  /** How high a hop has lifted it, and whether the sail is down. */
  air: number;
  lowered: boolean;
  /** Which way the crossing goes: 1 out to the island, -1 home. */
  way: 1 | -1;
  /** How far ahead of the boat he skis, on the ice; 0 aboard. */
  lead: number;
  /** How high the water stands, and whether the lantern is out. */
  tide: number;
  dark: boolean;
  seconds: number;
  random: () => number;
  /** Trips won, one at least: harder ones bring their dangers closer together. */
  level: number;
  /** Whether a light falls there: the lantern's, the lighthouse's or a fallen star's. */
  lit: (x: number, y: number, radius: number) => boolean;
  /** Something struck them. */
  hurt: (kind: 'bite' | 'blow', x: number, y: number) => void;
}

/** A place in a fixed set of dangers: `off` counts the seconds since it was last used, so what fades is not moved. */
export interface Slot {
  x: number;
  on: boolean;
  off: number;
  /** It has had its chance to strike. */
  spent: boolean;
  lit: boolean;
}

export const emptySlot = (): Slot => ({ x: 0, on: false, off: 9, spent: false, lit: false });

/** A slot out of use long enough to have faded from sight. */
export const freeSlot = <T extends Slot>(slots: readonly T[]): T | undefined => slots.find((slot) => !slot.on && slot.off > 1.5);

export function release(slot: Slot, seconds: number): void {
  if (slot.on) return;
  slot.off += seconds;
  slot.lit = false;
}

export function retire(slot: Slot): void {
  if (!slot.on) return;
  slot.on = false;
  slot.off = 0;
}

/** Whether something passed under the middle of the boat on this step, from either side. */
export const passed = (was: number, at: number, boatWas: number, boat: number): boolean => {
  const before = was - boatWas;
  const after = at - boat;
  return (before > 0 && after <= 0) || (before < 0 && after >= 0);
};

/** Seconds until another comes, fewer as the trips get harder. */
export const interval = (base: number, spread: number, { level, random }: Pick<Passing, 'level' | 'random'>): number => (base + random() * spread) * (1 - 0.09 * (level - 1));
