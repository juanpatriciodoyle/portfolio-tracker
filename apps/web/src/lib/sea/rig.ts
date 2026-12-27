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
const LOOKS = feel(0.45, 1);
const FEELING = feel(0.35, 0.85);
const HAIR = feel(0.7, 0.3);
const SKIRT = feel(0.8, 0.35);

export interface Figure {
  joints: Record<Joint, Spring>;
  yaw: Spring;
  /** How far hair and skirt trail behind, and how far a skirt flies out in a spin. */
  hair: Spring;
  skirt: Spring;
  flare: Spring;
  face: Record<Trait, Spring>;
  lastX: number;
  lastY: number;
}

export function newFigure(yaw = 0): Figure {
  const joints = Object.fromEntries(JOINTS.map((joint) => [joint, spring(0)])) as Record<Joint, Spring>;
  const face = Object.fromEntries(TRAITS.map((trait) => [trait, spring(0)])) as Record<Trait, Spring>;
  return { joints, yaw: spring(yaw), hair: spring(), skirt: spring(), flare: spring(), face, lastX: Number.NaN, lastY: 0 };
}

/** Which way to be turned: 0 faces the island, π faces home, π/2 has its back to us. */
export function turn(figure: Figure, yaw: number, seconds: number): void {
  // The short way round.
  pull(figure.yaw, figure.yaw.x + wrapAngle(yaw - figure.yaw.x), TURN, seconds);
}

export function move(figure: Figure, angles: Angles, seconds: number): void {
  for (const joint of JOINTS) pull(figure.joints[joint], angles[joint] ?? 0, FEELS[joint], seconds);
}

// ---------- Faces ----------

/**
 * `brow` raises both, `knit` lifts their inner ends (below 0, draws them down), `smile` turns the mouth up or down,
 * `open` parts it, `lids` closes the eyes, and `gazeX` and `gazeY` move the pupils across and up.
 */
export const TRAITS = ['brow', 'knit', 'smile', 'open', 'lids', 'gazeX', 'gazeY'] as const;
export type Trait = (typeof TRAITS)[number];
export type Mood = 'calm' | 'happy' | 'worried' | 'scared' | 'straining';

export const MOODS: Record<Mood, Record<Exclude<Trait, 'gazeX' | 'gazeY'>, number>> = {
  calm: { brow: 0, knit: 0, smile: 0.65, open: 0.15, lids: 0.09 },
  happy: { brow: 0.55, knit: 0, smile: 1, open: 0.55, lids: 0.1 },
  worried: { brow: 0.25, knit: 0.85, smile: -0.6, open: 0.12, lids: 0 },
  scared: { brow: 1, knit: 0.55, smile: -0.35, open: 1, lids: 0 },
  straining: { brow: -0.5, knit: -0.8, smile: -0.45, open: 0.35, lids: 0.45 },
};

/** Where the eyes go: -1 to 1 across and up. */
export interface Gaze {
  x: number;
  y: number;
}

export function express(figure: Figure, mood: Mood, gaze: Gaze, seconds: number): void {
  const { face } = figure;
  for (const [trait, value] of Object.entries(MOODS[mood]) as [Trait, number][]) pull(face[trait], value, FEELING, seconds);
  pull(face.gazeX, clamp(gaze.x, -1, 1), LOOKS, seconds);
  pull(face.gazeY, clamp(gaze.y, -1, 1), LOOKS, seconds);
}

/** How far a head is turned from its body towards us, so that its face shows: not at all with its back to us. */
export const headTurn = (yaw: number): number => -0.75 * Math.cos(yaw);

/** Seconds the eyes take to shut and open again. */
const BLINK = 0.24;

/** How far shut the eyes are at `time` from blinking alone: now and then, each person (`whose`) in their own time. */
export function blinkAt(time: number, whose: number): number {
  const every = 3.3 + whose * 0.7;
  const since = (time + whose * 1.9) % every;
  return since < BLINK ? Math.sin((Math.PI * since) / BLINK) ** 2 : 0;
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
  twin: { thigh: 0.262, shin: 0.25, torso: 0.34, head: 0.112, upper: 0.175, fore: 0.165, shoulder: 0.122, hip: 0.068, girth: 0.68 },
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

/** Holding on to the gunwale, leaning a little away from what is below, head up and watching. */
export const gripping = (drop: number): Angles => ({ ...seated(drop), lean: -0.1, armL: 1.15, elbowL: 0.35, armR: 1.35, elbowR: 0.25 });

/** Pulling away from what comes over the side, hands up to their chins, eyes still on it. */
export const cowering = (drop: number): Angles => ({ ...seated(drop + 0.04), lean: -0.34, armL: 1.15, elbowL: 2.15, armR: 1.0, elbowR: 2.25 });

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

/**
 * The two joints of a limb whose end is `forward` ahead of and `up` above where it starts, in the figure's side view.
 * A knee bends backwards (`bend` -1), an elbow forwards (1). Out of reach, it points straight at it.
 */
export function reach(upper: number, lower: number, forward: number, up: number, bend: 1 | -1): { first: number; second: number } {
  const far = clamp(Math.hypot(forward, up), Math.abs(upper - lower) + 1e-3, upper + lower - 1e-3);
  const fold = Math.acos(clamp((far * far - upper * upper - lower * lower) / (2 * upper * lower), -1, 1));
  const lead = Math.atan2(lower * Math.sin(fold), upper + lower * Math.cos(fold));
  return { first: Math.atan2(forward, -up) - bend * lead, second: bend * fold };
}

/** A step of a stair, and how high above each the hand rail runs. */
export interface Stair {
  /** How far along each step goes, and how high. */
  run: number;
  rise: number;
  rail: number;
  /** The steps there are, from the foot (0) to the top. */
  steps: number;
}

/** How he holds the lantern: out ahead of him as he climbs, low by his side as he stands. */
const HOLDING = { arm: 1.05, elbow: 0.75 } as const;
const RESTING = { arm: 0.34, elbow: 0.3 } as const;
const between = (from: number, to: number, part: number) => from + (to - from) * part;

/** Standing before a lock: the lantern low in the hand nearer us. `right` is 1 when that is his right. */
export function withLantern(right: number): Angles {
  return {
    ...STAND,
    armR: between(STAND.armR!, RESTING.arm, right),
    elbowR: between(STAND.elbowR!, RESTING.elbow, right),
    armL: between(RESTING.arm, STAND.armL!, right),
    elbowL: between(RESTING.elbow, STAND.elbowL!, right),
  };
}

/**
 * The father climbing, `step` steps up from the foot of the stair: each foot lands on a step in turn, one hand keeps to
 * the rail ahead of him and the other holds the lantern. `right` is 1 with the rail on his right.
 */
export function onStair(stair: Stair, step: number, right: number): Angles {
  const build = BUILDS.father;
  const lean = 0.2;
  const drop = 0.1;
  const hip = hipHeight('father') - drop;
  const planted = Math.floor(step + 0.5);
  const part = step + 0.5 - planted;
  // One foot stays on its step while the other swings from the step behind it to the step ahead.
  const leg = (swinging: boolean) => {
    const at = clamp(swinging ? planted - 1 + 2 * part * part * (3 - 2 * part) : planted, 0, stair.steps);
    const lift = swinging ? 0.13 * Math.sin(Math.PI * part) : 0;
    // The ankle, a little above the sole, seen from the hip.
    return reach(build.thigh, build.shin, (at - step) * stair.run, (at - step) * stair.rise + 0.06 + lift - hip, -1);
  };
  const even = planted % 2 === 0;
  const [left, rightLeg] = [leg(!even), leg(even)];
  const chest = 0.85 * build.torso;
  const ahead = clamp(step + 1.2, 0, stair.steps) - step;
  const rail = reach(build.upper, build.fore + 0.035, ahead * stair.run - Math.sin(lean) * chest, ahead * stair.rise + stair.rail - (hip + 0.05 + Math.cos(lean) * chest), 1);
  return {
    lean,
    nod: -0.1,
    drop,
    legL: left.first,
    kneeL: left.second,
    legR: rightLeg.first,
    kneeR: rightLeg.second,
    armR: between(HOLDING.arm, rail.first, right),
    elbowR: between(HOLDING.elbow, rail.second, right),
    armL: between(rail.first, HOLDING.arm, right),
    elbowL: between(rail.second, HOLDING.elbow, right),
  };
}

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

/** Split wood lies across her arms: held level, whatever her legs are about, so that it stays clear of her face. */
export const withArmful = (under: Angles): Angles => ({ ...under, lean: -0.06, armL: 0.3, elbowL: 1.45, armR: 0.3, elbowR: 1.45 });
/** Knees bent at the oven's mouth, or the fire, putting it in. */
export const stoking: Angles = { lean: 0.6, nod: 0.15, legL: 0.4, kneeL: -0.6, legR: -0.15, kneeR: -0.4, drop: 0.28, armL: 0.65, elbowL: 0.4, armR: 0.65, elbowR: 0.4 };

/** Down on her knees in the shallows, holding out what the turtle eats. */
export const feeding = (time: number): Angles => ({ ...kneeling(0.5), lean: 0.75, nod: 0.1, armR: 0.8 + Math.sin(time * 2.4) * 0.06, elbowR: 0.15, armL: 0.5, elbowL: 0.6 });

/** The tray level between her hands, whatever her legs are about. `bent` 1 as she holds it down to one of them. */
export const withTray = (under: Angles, bent = 0): Angles => ({
  ...under,
  lean: 0.03 + 0.3 * bent,
  drop: (under.drop ?? 0) + 0.14 * bent,
  ...(bent > 0 ? { legL: 0.3, kneeL: -0.5, legR: -0.1, kneeR: -0.35 } : {}),
  armL: 0.35,
  elbowL: 1.25,
  armR: 0.35,
  elbowR: 1.25,
});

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

// The weathers.

/** On skis, towing: knees bent, leaning into it, the rope in both hands behind him. `time` sets his stride. */
export const skiing = (time: number, going: number): Angles => ({
  lean: 0.34,
  nod: -0.2,
  drop: 0.12,
  legL: 0.55 + Math.sin(time * 4.5) * 0.3 * going,
  legR: 0.55 - Math.sin(time * 4.5) * 0.3 * going,
  kneeL: -0.85,
  kneeR: -0.85,
  armL: -0.85 - Math.sin(time * 4.5) * 0.25 * going,
  elbowL: 0.35,
  armR: -0.85 + Math.sin(time * 4.5) * 0.25 * going,
  elbowR: 0.35,
});

/** Holding on to the mast against the sea. */
export const holdingOn: Angles = { lean: 0.22, nod: 0.2, legL: 0.45, kneeL: -0.7, legR: -0.3, kneeR: -0.55, drop: 0.14, armR: 1.75, elbowR: 0.45, armL: 1.35, elbowL: 0.7 };

/** The girls, huddled low with their arms over their heads. */
export const huddled = (drop: number): Angles => ({ ...seated(drop + 0.06), lean: 0.3, nod: 0.45, armL: 2.6, elbowL: 1.9, armR: 2.45, elbowR: 2 });

/** Sat by the fire, eating what she made. */
export const eating = (time: number, drop: number): Angles => ({ ...seated(drop), nod: 0.15, armR: 0.95 + Math.max(0, Math.sin(time * 1.7)) * 0.55, elbowR: 1.1 + Math.max(0, Math.sin(time * 1.7)) * 0.8, armL: 0.6, elbowL: 0.9 });

export const shovelling = (part: number): Angles => (part < 0.55 ? { lean: 0.75, nod: 0.25, legL: 0.45, kneeL: -0.6, legR: -0.2, kneeR: -0.45, drop: 0.14, armL: 0.95, elbowL: 0.35, armR: 0.75, elbowR: 0.3 } : { ...STAND, lean: -0.08, armL: 1.9, elbowL: 0.6, armR: 1.6, elbowR: 0.55, legL: 0.3, kneeL: -0.25 });

/** Holding the board up against the wind, round the fire. */
export const sheltering: Angles = { lean: 0.55, nod: 0.25, legL: 0.6, kneeL: -1.1, legR: -0.1, kneeR: -1.2, drop: 0.3, armL: 1.3, elbowL: 0.35, armR: 1.45, elbowR: 0.3 };

/** Bent low over the wet sand, gathering mussels. */
export const gathering = (time: number): Angles => ({ lean: 1.05, nod: 0.2, legL: 0.5, kneeL: -0.75, legR: 0.15, kneeR: -0.6, drop: 0.2, armL: 0.55, elbowL: 0.3, armR: 0.7 + Math.sin(time * 4) * 0.35, elbowR: 0.35 });

/** Stirring the pot on the fire. */
export const stirring = (time: number): Angles => ({ ...STAND, lean: 0.4, nod: 0.25, legL: 0.3, kneeL: -0.5, legR: -0.1, kneeR: -0.35, drop: 0.14, armR: 1.1 + Math.sin(time * 3.4) * 0.22, elbowR: 0.55 + Math.cos(time * 3.4) * 0.3, armL: 0.5, elbowL: 1.1 });

/** The lamp held out high, looking to sea. */
export const lampHigh: Angles = { ...STAND, lean: 0.05, nod: -0.1, armR: 1.75, elbowR: 0.55 };

/** Pointing at the sky. */
export const pointing: Angles = { ...STAND, nod: -0.45, armL: 2.45, elbowL: 0.12, armR: 0.5, elbowR: 0.8 };

/** Lifting the paper lantern up and letting it go. `part` 0 to 1. */
export const releasing = (part: number): Angles => ({ ...STAND, nod: -0.2 - part * 0.2, armL: 1.2 + part * 1.4, elbowL: 0.6 - part * 0.4, armR: 1.2 + part * 1.4, elbowR: 0.6 - part * 0.4 });
