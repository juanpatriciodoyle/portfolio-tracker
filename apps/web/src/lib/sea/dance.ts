/**
 * The homecoming dance, a taquirari in four figures: she hops and spins with her handkerchief as they land; he takes her
 * hands and they whirl one way and then the other; the four of them in a ring, arms up on one hop and down on the next;
 * and in a line she leads them zigzagging to the fire. Pure: where each dancer is follows from the seconds since the
 * dawn and the beats of the tune.
 */
import { lerp, smooth, TAU, wrapAngle } from './math';
import { JOINTS, type Angles, type Joint } from './rig';
import { secondsPerBeat, TUNES } from './score';
import { PLACES } from './world';

export const BEAT = secondsPerBeat(TUNES.home);
export const DANCERS = ['mother', 'father', 'twinA', 'twinB'] as const;
export type Dancer = (typeof DANCERS)[number];

/** Seconds after the dawn at which each figure begins, and at which the last one ends. */
export const FIGURES = { solo: 0, pair: 4.5, ring: 10.5, line: 16.5, end: 21 } as const;
/** Seconds over which one figure turns into the next. */
const CHANGE = 0.8;

export interface Step {
  x: number;
  z: number;
  /** Metres off the ground. */
  hop: number;
  /** Which way they face: forward is (cos, -sin) over x and z. */
  yaw: number;
  angles: Angles;
  /** How far their skirts fly, 0 to 1. */
  flare: number;
}

/** Where the dancing is: on the open sand between the fire and the jetty. */
export const FLOOR = PLACES.fire + 1.8;

const facing = (dx: number, dz: number): number => Math.atan2(-dz, dx);
const hopping = (beat: number, height: number): number => height * Math.abs(Math.sin(Math.PI * beat));

/** One foot and then the other, a beat each. */
function skip(beat: number, lift: number): Angles {
  const side = Math.sin(Math.PI * beat);
  const [left, right] = [Math.max(0, side), Math.max(0, -side)];
  return { legL: lift * left, kneeL: -2 * lift * left - 0.08, legR: lift * right, kneeR: -2 * lift * right - 0.08 };
}

type Figure = (dancer: Dancer, seconds: number, beat: number) => Step | null;

const solo: Figure = (dancer, seconds, beat) => {
  if (dancer !== 'mother') return null;
  return {
    x: FLOOR - 0.3 + 0.45 * Math.sin((Math.PI * beat) / 4),
    z: 0.2,
    hop: hopping(beat, 0.13),
    // Twice round, coming out of the spin facing him as he takes her hands.
    yaw: TAU * 2 * smooth(0, FIGURES.pair - CHANGE / 2, seconds),
    // The handkerchief high in her right hand, her left on her hip.
    angles: { ...skip(beat, 0.45), armR: 2.55 + 0.3 * Math.sin(Math.PI * beat), elbowR: 0.45 + 0.35 * Math.sin(Math.PI * beat * 2), armL: 0.3, elbowL: 1.9, lean: -0.04 },
    flare: 0.85,
  };
};

const pair: Figure = (dancer, seconds, beat) => {
  if (dancer === 'twinA' || dancer === 'twinB') {
    // The girls hop and clap on either side.
    const side = dancer === 'twinA' ? -1 : 1;
    const clap = Math.abs(Math.sin(Math.PI * beat));
    return { x: FLOOR + side * 1.15, z: 0.25, hop: hopping(beat, 0.07), yaw: facing(-side, 0.5), angles: { armL: 1.35, armR: 1.35, elbowL: 0.45 + 0.8 * clap, elbowR: 0.45 + 0.8 * clap }, flare: 0.25 };
  }
  // One way and then the other: round goes out and comes back.
  const round = TAU * 1.2 * Math.sin((Math.PI * (seconds - FIGURES.pair)) / (FIGURES.ring - FIGURES.pair));
  const side = dancer === 'father' ? 1 : -1;
  const [dx, dz] = [side * Math.cos(round), side * Math.sin(round)];
  return {
    x: FLOOR + 0.38 * dx,
    z: 0.32 * dz,
    hop: hopping(beat, 0.06),
    yaw: facing(-dx, -dz),
    // Holding hands, each leaning back against the other's weight.
    angles: { ...skip(beat, 0.25), armL: 1.35, armR: 1.35, elbowL: 0.2, elbowR: 0.2, lean: -0.14 },
    flare: 1,
  };
};

const PLACE_IN_RING: Record<Dancer, number> = { father: 0, twinA: 1, mother: 2, twinB: 3 };

const ring: Figure = (dancer, seconds, beat) => {
  // Not quite once round, so that nobody ends with their back square to us as the line sets off.
  const turned = (1.75 * Math.PI * (seconds - FIGURES.ring)) / (FIGURES.line - FIGURES.ring);
  const at = (PLACE_IN_RING[dancer] * Math.PI) / 2 + turned;
  const [dx, dz] = [Math.cos(at), Math.sin(at)];
  // Arms up on one hop, down on the next.
  const up = 0.5 + 0.5 * Math.cos(Math.PI * beat);
  const arm = lerp(0.55, 2.5, smooth(0, 1, up));
  return { x: FLOOR + 0.68 * dx, z: 0.46 * dz, hop: hopping(beat, 0.1), yaw: facing(-dx, -dz), angles: { ...skip(beat, 0.3), armL: arm, armR: arm, elbowL: 0.25, elbowR: 0.25 }, flare: 0.5 };
};

const ORDER: Record<Dancer, number> = { mother: 0, father: 1, twinA: 2, twinB: 3 };

const line: Figure = (dancer, seconds, beat) => {
  const place = ORDER[dancer];
  const part = smooth(FIGURES.line, FIGURES.end, seconds);
  const zig = (of: number) => 0.36 * Math.sin((of * 1.5 - place * 0.17) * TAU) * smooth(0, 0.18, of);
  // A long sweep out towards the jetty and back round to the fire.
  const x = (of: number) => lerp(FLOOR - 0.45 + place * 0.55, PLACES.fire + 0.5 + place * 0.55, of) + 1.1 * Math.sin(Math.PI * of);
  // Facing us as they form up, then the way they go: out towards the jetty, round past us, and on to the fire.
  const heading = (Math.PI / 2) * (smooth(0, 0.15, part) - 1) - Math.PI * smooth(0.27, 0.57, part);
  return {
    x: x(part),
    z: zig(part),
    hop: hopping(beat, 0.07),
    yaw: heading + 0.3 * Math.sin((part * 1.5 - place * 0.17) * TAU) * smooth(0, 0.18, part),
    // Hands on the shoulders of the one before; she, leading, waves them on.
    angles: { ...skip(beat, 0.4), ...(dancer === 'mother' ? { armR: 2.4 + 0.3 * Math.sin(Math.PI * beat), elbowR: 0.5, armL: 0.3, elbowL: 1.8 } : { armL: 1.3, armR: 1.3, elbowL: 0.15, elbowR: 0.15 }), lean: 0.05 },
    flare: 0.45,
  };
};

const BY_ORDER = [
  { from: FIGURES.solo, figure: solo },
  { from: FIGURES.pair, figure: pair },
  { from: FIGURES.ring, figure: ring },
  { from: FIGURES.line, figure: line },
] as const;

/** Part of the way from one step to another. */
function between(from: Step, to: Step, part: number): Step {
  const angles = Object.fromEntries(JOINTS.map((joint: Joint) => [joint, lerp(from.angles[joint] ?? 0, to.angles[joint] ?? 0, part)])) as Angles;
  return { x: lerp(from.x, to.x, part), z: lerp(from.z, to.z, part), hop: lerp(from.hop, to.hop, part), yaw: from.yaw + wrapAngle(to.yaw - from.yaw) * part, angles, flare: lerp(from.flare, to.flare, part) };
}

/** What a dancer does `seconds` after the dawn, on the tune's `beat`; null while it is not theirs to dance. */
export function dance(dancer: Dancer, seconds: number, beat: number): Step | null {
  if (seconds < 0 || seconds >= FIGURES.end) return null;
  let index = 0;
  while (index < BY_ORDER.length - 1 && seconds >= BY_ORDER[index + 1]!.from - CHANGE / 2) index += 1;
  const now = BY_ORDER[index]!;
  const step = now.figure(dancer, seconds, beat);
  const before = BY_ORDER[index - 1];
  const part = smooth(now.from - CHANGE / 2, now.from + CHANGE / 2, seconds);
  if (!before || part >= 1) return step;
  const last = before.figure(dancer, seconds, beat);
  // One who joins here has nothing to turn from.
  return last && step ? between(last, step, part) : (step ?? last);
}
