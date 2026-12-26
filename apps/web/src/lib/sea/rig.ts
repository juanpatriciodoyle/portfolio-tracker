/**
 * Bodies are skeletons. A pose only says where each joint should be; every joint has its own spring, so hands arrive
 * after shoulders and hair after heads. Angles are in radians in the figure's own side view: a limb swung forward is
 * positive, a knee bends backwards (negative), and `drop` is how far the hips come down, in metres.
 */
import { clamp, feel, pull, spring, wrapAngle, type Feel, type Spring } from './math';

export const JOINTS = ['lean', 'nod', 'armL', 'elbowL', 'armR', 'elbowR', 'legL', 'kneeL', 'legR', 'kneeR', 'drop'] as const;
export type Joint = (typeof JOINTS)[number];
export type Angles = Partial<Record<Joint, number>>;

const FEELS: Record<Joint, Feel> = {
  lean: feel(0.45, 0.8),
  nod: feel(0.6, 0.65),
  armL: feel(0.46, 0.75),
  armR: feel(0.46, 0.75),
  elbowL: feel(0.46, 0.55),
  elbowR: feel(0.46, 0.55),
  legL: feel(0.34, 0.8),
  legR: feel(0.34, 0.8),
  kneeL: feel(0.36, 0.75),
  kneeR: feel(0.36, 0.75),
  drop: feel(0.4, 0.75),
};
const TURN = feel(0.55, 0.9);
const HAIR = feel(0.7, 0.3);
const SKIRT = feel(0.8, 0.35);

export interface Figure {
  joints: Record<Joint, Spring>;
  yaw: Spring;
  /** How far hair and skirt trail behind. */
  hair: Spring;
  skirt: Spring;
  lastX: number;
  lastY: number;
}

export function newFigure(yaw = 0): Figure {
  const joints = Object.fromEntries(JOINTS.map((joint) => [joint, spring(0)])) as Record<Joint, Spring>;
  return { joints, yaw: spring(yaw), hair: spring(), skirt: spring(), lastX: Number.NaN, lastY: 0 };
}

/** Which way to be turned: 0 faces the island, π faces home, π/2 has its back to us. */
export function turn(figure: Figure, yaw: number, seconds: number): void {
  // The short way round.
  pull(figure.yaw, figure.yaw.x + wrapAngle(yaw - figure.yaw.x), TURN, seconds);
}

export function move(figure: Figure, angles: Angles, seconds: number): void {
  for (const joint of JOINTS) pull(figure.joints[joint], angles[joint] ?? 0, FEELS[joint], seconds);
}

/** Hair and skirt swing against the body's own movement. */
export function trail(figure: Figure, x: number, y: number, seconds: number): void {
  const vx = Number.isNaN(figure.lastX) ? 0 : clamp((x - figure.lastX) / seconds, -8, 8);
  const vy = Number.isNaN(figure.lastX) ? 0 : clamp((y - figure.lastY) / seconds, -8, 8);
  figure.lastX = x;
  figure.lastY = y;
  const forward = Math.cos(figure.yaw.x);
  pull(figure.hair, clamp(-vx * forward * 0.11 - vy * 0.09, -0.9, 0.9), HAIR, seconds);
  pull(figure.skirt, clamp(-vx * forward * 0.07 - vy * 0.03, -0.45, 0.45), SKIRT, seconds);
}

// ---------- Bodies ----------

export type Kind = 'father' | 'twin' | 'mother';

export interface Build {
  thigh: number;
  shin: number;
  torso: number;
  head: number;
  upper: number;
  fore: number;
  shoulder: number;
  hip: number;
  girth: number;
}

export const BUILDS: Record<Kind, Build> = {
  father: { thigh: 0.45, shin: 0.43, torso: 0.57, head: 0.125, upper: 0.31, fore: 0.29, shoulder: 0.2, hip: 0.1, girth: 1 },
  // Five years old: a big head and short legs, about six tenths of his height.
  twin: { thigh: 0.282, shin: 0.27, torso: 0.37, head: 0.115, upper: 0.18, fore: 0.17, shoulder: 0.125, hip: 0.07, girth: 0.68 },
  mother: { thigh: 0.43, shin: 0.42, torso: 0.52, head: 0.118, upper: 0.29, fore: 0.27, shoulder: 0.17, hip: 0.095, girth: 0.9 },
};

export const hipHeight = (kind: Kind): number => BUILDS[kind].thigh + BUILDS[kind].shin + 0.06 * BUILDS[kind].girth;

/** A figure as it stands, for finding where one of its hands is. */
export interface Standing {
  x: number;
  y: number;
  z: number;
  yaw: number;
  roll: number;
  joints: (joint: Joint) => number;
}

/**
 * Where a hand, or the middle of a forearm (`along` from 0 at the elbow to 1 at the hand), is in the world. `side` is 1
 * for the right arm, -1 for the left.
 */
export function armPoint(kind: Kind, who: Standing, side: 1 | -1, along = 1): { x: number; y: number; z: number } {
  const build = BUILDS[kind];
  const g = build.girth;
  const lean = who.joints('lean');
  const arm = who.joints(side === 1 ? 'armR' : 'armL');
  const elbow = arm + who.joints(side === 1 ? 'elbowR' : 'elbowL');
  const chest = 0.85 * build.torso;
  const reach = (build.fore + 0.035 * g) * along;
  // In the figure's own side view: forward and up.
  const forward = Math.sin(lean) * chest + Math.sin(arm) * build.upper + Math.sin(elbow) * reach;
  const up = hipHeight(kind) - who.joints('drop') + 0.05 * g + Math.cos(lean) * chest - Math.cos(arm) * build.upper - Math.cos(elbow) * reach;
  const across = side * build.shoulder;
  const along_ = forward * Math.cos(who.yaw) + across * Math.sin(who.yaw);
  const z = -forward * Math.sin(who.yaw) + across * Math.cos(who.yaw);
  return { x: who.x + along_ * Math.cos(who.roll) - up * Math.sin(who.roll), y: who.y + along_ * Math.sin(who.roll) + up * Math.cos(who.roll), z: who.z + z };
}

// ---------- Poses ----------

export const STAND: Angles = { lean: 0.03, armL: 0.06, armR: -0.04, elbowL: 0.18, elbowR: 0.14 };

export function walking(phase: number, run = false): Angles {
  const swing = Math.sin(phase);
  const leg = run ? 0.85 : 0.5;
  const knee = run ? 1.5 : 0.85;
  const arm = run ? 0.75 : 0.35;
  return {
    lean: run ? 0.22 : 0.07,
    legL: leg * swing,
    legR: -leg * swing,
    kneeL: -knee * Math.max(0, Math.cos(phase)) - 0.08,
    kneeR: -knee * Math.max(0, -Math.cos(phase)) - 0.08,
    armL: -arm * swing,
    armR: arm * swing,
    elbowL: run ? 1.2 : 0.35,
    elbowR: run ? 1.2 : 0.35,
    drop: (run ? 0.05 : 0.025) * Math.abs(Math.cos(phase)),
  };
}

export const waving = (time: number): Angles => ({ ...STAND, armR: 2.75, elbowR: 0.35 + Math.sin(time * 9) * 0.5, nod: -0.08 });

export const cheering = (time: number): Angles => ({ ...STAND, armL: 2.9 + Math.sin(time * 7) * 0.2, armR: 2.9 - Math.sin(time * 7) * 0.2, elbowL: 0.25, elbowR: 0.25, lean: -0.05 });

/** Sat on a bench or a thwart, with the hips `drop` metres down. */
export const seated = (drop: number): Angles => ({ lean: 0.04, legL: 1.45, kneeL: -1.4, legR: 1.38, kneeR: -1.5, armL: 0.45, elbowL: 0.7, armR: 0.3, elbowR: 0.85, drop });

/** Holding on to the gunwale, leaning away from what is below. */
export const gripping = (drop: number): Angles => ({ ...seated(drop), lean: -0.16, nod: 0.3, armL: 1.15, elbowL: 0.35, armR: 1.35, elbowR: 0.25 });

/** Pulling away from what comes over the side, hands up to their chins. */
export const cowering = (drop: number): Angles => ({ ...seated(drop + 0.04), lean: -0.34, nod: 0.45, armL: 1.15, elbowL: 2.15, armR: 1.0, elbowR: 2.25 });

export const leaping = (drop: number): Angles => ({ lean: -0.04, legL: 1.7, kneeL: -1.3, legR: 1.3, kneeR: -1.1, armL: 2.5, elbowL: 0.3, armR: 2.2, elbowR: 0.45, drop: drop - 0.05 });

export const kneeling = (drop: number): Angles => ({ lean: 0.32, nod: 0.2, legL: 0.75, kneeL: -2.1, legR: -0.05, kneeR: -1.65, armL: 1.1, elbowL: 0.55, armR: 1.25, elbowR: 0.45, drop });

/** Tying the cloth: the hands go round and round. */
export const tying = (time: number, drop: number): Angles => ({ ...kneeling(drop), elbowL: 0.6 + Math.sin(time * 8) * 0.25, elbowR: 0.5 - Math.sin(time * 8) * 0.25 });

/** At the mast, one hand on it, feet apart. */
export const atMast: Angles = { lean: 0.05, legL: 0.2, kneeL: -0.12, legR: -0.16, kneeR: -0.08, armR: 1.5, elbowR: 0.22, armL: -0.08, elbowL: 0.3 };

export const braced: Angles = { ...atMast, lean: 0.36, drop: 0.2, legL: 0.6, kneeL: -1.05, legR: -0.1, kneeR: -0.85, armL: 0.5 };

export const jumped: Angles = { ...atMast, lean: -0.08, legL: 0.55, kneeL: -0.95, legR: 0.12, kneeR: -0.6, armL: 2.3, elbowL: 0.2 };

/** Bitten: down on the deck, holding his arm. */
export const hurt: Angles = { lean: 0.48, nod: 0.38, legL: 1.5, kneeL: -0.55, legR: 1.2, kneeR: -1.5, armL: 0.75, elbowL: 1.25, armR: 0.45, elbowR: 0.95, drop: 0.68 };

export const climbing = (phase: number): Angles => ({
  lean: 0.12,
  nod: -0.1,
  armL: 2.55 + 0.35 * Math.sin(phase),
  elbowL: 0.55 - 0.3 * Math.sin(phase),
  armR: 2.55 - 0.35 * Math.sin(phase),
  elbowR: 0.55 + 0.3 * Math.sin(phase),
  legL: 0.55 + 0.5 * Math.sin(phase),
  kneeL: -1.25 - 0.3 * Math.sin(phase),
  legR: 0.55 - 0.5 * Math.sin(phase),
  kneeR: -1.25 + 0.3 * Math.sin(phase),
});

export const cranking = (angle: number): Angles => ({
  lean: 0.24 + 0.08 * Math.sin(angle),
  legL: 0.22,
  kneeL: -0.25,
  legR: -0.2,
  kneeR: -0.15,
  armL: 1.05 + 0.45 * Math.cos(angle),
  elbowL: 0.6 + 0.35 * Math.sin(angle),
  armR: 1.1 + 0.45 * Math.cos(angle + 0.5),
  elbowR: 0.55 + 0.35 * Math.sin(angle + 0.5),
});

export const embracing: Angles = { ...kneeling(0.34), armL: 1.45, elbowL: 0.5, armR: 1.3, elbowR: 0.65, nod: 0.1 };

/** Sat on the sand, soaked. */
export const onSand = (drop: number): Angles => ({ lean: 0.18, nod: 0.25, legL: 1.62, kneeL: -0.35, legR: 1.5, kneeR: -0.9, armL: 0.55, elbowL: 0.9, armR: 0.5, elbowR: 1.1, drop });

// The mother's work.

/** Bend to the basket, reach up to the line. `part` runs from 0 to 1 over one shirt. */
export function pegging(part: number): Angles {
  if (part < 0.42) return { lean: 0.95, nod: 0.2, legL: 0.25, kneeL: -0.4, legR: 0.1, kneeR: -0.3, armL: 0.75, elbowL: 0.25, armR: 0.95, elbowR: 0.2, drop: 0.12 };
  if (part < 0.82) return { ...STAND, lean: -0.04, nod: -0.25, armL: 2.55, elbowL: 0.35, armR: 2.75, elbowR: 0.2 };
  return { ...STAND, armL: 0.7, elbowL: 0.6, armR: 0.8, elbowR: 0.6 };
}

export const casting = (time: number): Angles =>
  time < 0.75
    ? { ...STAND, lean: -0.14, armR: -0.75, elbowR: 0.5, armL: 0.6, elbowL: 0.8, legL: 0.3, kneeL: -0.2 }
    : { ...STAND, lean: 0.2, armR: 1.85, elbowR: 0.15, armL: 0.9, elbowL: 0.6, legL: 0.3, kneeL: -0.2 };

export const angling = (time: number): Angles => ({ ...STAND, lean: 0.04, nod: 0.12 + Math.sin(time * 0.7) * 0.06, armR: 0.95, elbowR: 0.75, armL: 0.6, elbowL: 1.05 });

export const striking: Angles = { ...STAND, lean: -0.2, armR: 2.1, elbowR: 0.5, armL: 1.4, elbowL: 0.7, legL: 0.35, kneeL: -0.3 };

export const reeling = (time: number): Angles => ({ ...STAND, lean: -0.08, armR: 1.35, elbowR: 0.7, armL: 1.05 + Math.sin(time * 13) * 0.16, elbowL: 1 + Math.cos(time * 13) * 0.22 });

/** Basting the asado with brine: the brush goes up and down the ribs. */
export const basting = (time: number): Angles => ({ ...STAND, lean: 0.3, nod: 0.18, legL: 0.3, kneeL: -0.45, legR: -0.1, kneeR: -0.35, drop: 0.14, armR: 1.35 + Math.sin(time * 4.2) * 0.3, elbowR: 0.3, armL: 0.55, elbowL: 1.1 });

/** Taking the iron cross in both hands and turning it. */
export const turningStake: Angles = { ...STAND, lean: 0.34, legL: 0.4, kneeL: -0.55, legR: -0.15, kneeR: -0.4, drop: 0.16, armL: 1.45, elbowL: 0.35, armR: 1.55, elbowR: 0.3 };

/** The man with his arm held out over the side, keeping it off. */
export const fending: Angles = { lean: 0.46, nod: 0.3, legL: 0.55, kneeL: -0.95, legR: -0.2, kneeR: -0.7, drop: 0.3, armR: 1.12, elbowR: 0.14, armL: 0.35, elbowL: 1.1 };

/** Pouring the water on the yerba: the gourd in one hand, the flask tipped over it in the other. */
export const pouring: Angles = { ...STAND, lean: 0.16, nod: 0.3, armR: 0.75, elbowR: 1.15, armL: 1.25, elbowL: 0.75 };
export const sipping: Angles = { ...STAND, nod: -0.05, armR: 0.75, elbowR: 2.05, armL: 0.1, elbowL: 0.25 };
export const offering: Angles = { ...STAND, lean: 0.42, nod: 0.12, legL: 0.3, kneeL: -0.5, legR: -0.1, kneeR: -0.35, drop: 0.16, armR: 1.05, elbowR: 0.2, armL: 0.2, elbowL: 0.4 };
/** A girl on the thwart, taking the mate in both hands, then drinking from it. */
export const receiving = (drop: number): Angles => ({ ...seated(drop), lean: 0.22, armR: 1.25, elbowR: 0.45, armL: 1.2, elbowL: 0.5 });
export const supping = (drop: number): Angles => ({ ...seated(drop), lean: 0.02, nod: 0.05, armR: 0.8, elbowR: 1.95, armL: 0.75, elbowL: 2 });

/** Slow up, fast down. `part` runs from 0 to 1 over one log. */
export function chopping(part: number): Angles {
  if (part < 0.58) return { lean: -0.12, nod: -0.05, legL: 0.34, kneeL: -0.25, legR: -0.25, kneeR: -0.2, armL: 2.95, elbowL: 0.45, armR: 3.05, elbowR: 0.4 };
  if (part < 0.78) return { lean: 0.62, nod: 0.15, legL: 0.45, kneeL: -0.55, legR: -0.2, kneeR: -0.35, armL: 0.75, elbowL: 0.15, armR: 0.85, elbowR: 0.1, drop: 0.12 };
  return { lean: 0.22, legL: 0.34, kneeL: -0.3, legR: -0.24, kneeR: -0.2, armL: 1.1, elbowL: 0.5, armR: 1.2, elbowR: 0.5 };
}

export const kneading = (time: number): Angles => ({ ...STAND, lean: 0.24, nod: 0.22, armL: 0.85 + Math.sin(time * 6.5) * 0.2, elbowL: 0.75, armR: 0.85 - Math.sin(time * 6.5) * 0.2, elbowR: 0.75 });

export const lighting = (phase: number, moving: boolean): Angles => ({ ...(moving ? walking(phase) : STAND), armR: 2.25, elbowR: 0.45, nod: -0.2 });

export const carrying = (phase: number): Angles => ({ ...walking(phase, true), armL: 1.15, elbowL: 1, armR: 1.25, elbowR: 0.95 });
