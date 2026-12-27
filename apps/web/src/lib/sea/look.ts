/**
 * How the night looks, stepped with the rules: every place, angle and glow that is drawn lives here and is moved by
 * physics or a spring, never set. The drawing only reads it.
 */
import { cameraGoal, type View } from './camera';
import { newCreatureLook, stepCreatureLook, type CreatureLook } from './creatureLook';
import { homeHeight } from './ground';
import { COURSE, woodLeg } from './course';
import type { Glimpsed } from './glimpse';
import { boatToWorld, type BoatFrame } from './hull';
import { LIGHT } from './light';
import { focusOf, layoutOf, LAYOUT, PIECES, piecesOf, settingOf, workingOf, type Lock } from './locks/lock';
import { blinking } from './locks/shutters';
import { BEAT, dance, DANCERS, type Dancer } from './dance';
import { GIFTS, isWon } from './gifts';
import { clamp, feel, lerp, pull, smooth, spring, TAU, towards, wrapAngle, type Spring } from './math';
import type { Moon } from './moon';
import { afterDance, AT_OVEN, CHOP_SECONDS, DINNER, enoughWood, FEED_SECONDS, FISHING, GATHER_SECONDS, KITCHEN_METRES, newMother, onTheWay, PEG_SECONDS, SERVING, SHIRTS, stepMother, STOKE_SECONDS, taskOf, TASK_SECONDS, toBlock, type Chore, type Errand, type Mother, type Task } from './mother';
import * as pose from './rig';
import { STAR } from './star';
import type { Landing } from './rescue';
import { DANCE_ON, musicOf } from './sound';
import { BEAM, BOARD_SECONDS, CLIMB, DAWN_SECONDS, DISEMBARK_SECONDS, veilOf } from './step';
import { heelOf, newStrike, releaseAt, strikeAt, type SharkPlace, type Strike } from './strike';
import { SKI } from './threats/crack';
import { hunting, SHARK, SHARKS, type Shark } from './threats/shark';
import { flightRun, FLOORS, GALLERY_SPOT, PANEL, STAIR, STEPS, stairAt, type Place } from './tower';
import { waveHeight, waveSlope } from './water';
import { iceOf, raging, stirring } from './weather';
import { newWeatherLook, stepWeatherLook, type WeatherLook } from './weatherLook';
import { atSea, BEACH, BLOCK_Z, groundAt, PLACES, playable, type World } from './world';

/** A person: a skeleton, and whether it is aboard (0) or on its own feet ashore (1). */
export interface Person {
  figure: pose.Figure;
  ashore: Spring;
  /** Where it walks to on land. */
  x: number;
  y: number;
  stride: number;
  /** Where it sits or stands aboard, moved when it moves about the boat. */
  seat: { x: Spring; y: Spring; z: Spring };
  at: { x: number; y: number; z: number; roll: number };
}

export interface SharkLook {
  yaw: Spring;
  pitch: Spring;
  roll: Spring;
  jaw: Spring;
  alpha: Spring;
  z: Spring;
  /** How much of it shows through the water, and how its eyes catch the lantern. */
  seen: Spring;
  eyes: Spring;
  swim: number;
  x: number;
  y: number;
  /** What a strike's path leaves behind, added to where the rules have it and let die away. */
  off: { x: Spring; y: Spring };
  strike: Strike | null;
  release: { at: SharkPlace; seconds: number } | null;
}

export const PROPS = ['rod', 'axe', 'basket', 'shirt', 'taper', 'blanket', 'brush', 'dough', 'fish', 'cast', 'lamp', 'shovel', 'lantern', 'boots', 'shawl', 'spoon', 'kerchief', 'blooms', 'wood', 'tray'] as const;
export type Prop = (typeof PROPS)[number];

/** The mate, passed round on the way: its seconds, who holds it and where it is. */
export interface Mate {
  /** Seconds since he poured, or -1 while it is put away. */
  time: number;
  served: boolean;
  shown: Spring;
  flask: Spring;
  /** From his hand (0) to hers (1). */
  passed: Spring;
  at: { x: number; y: number; z: number };
  pot: { x: number; y: number; z: number };
}

export interface StarLook {
  x: number;
  y: number;
  glow: Spring;
  /** The streak across the sky, and how far along it has got. */
  sky: Spring;
  streak: number;
  held: Spring;
}

/** Inside the lighthouse: the opened tower, his way up it and the lock before him. */
export interface TowerLook {
  /** The front of the tower, from whole (0) to opened (1). */
  cut: Spring;
  /** How much of him moves as on a stair (1), not standing or walking (0); and whether the rail is on his right. */
  gait: Spring;
  rail: Spring;
  /** The lock's panel: how much of it shows, which lock it is (1 shutters, 2 gears, 3 candles) and on which floor. */
  shown: Spring;
  /** How soft the lens makes all but what is to be solved. */
  soft: Spring;
  kind: number;
  floor: number;
  /** The lock last before him, still drawn as its panel fades, and the seconds it stays up once solved. */
  lock: Lock | null;
  solved: number;
  pieces: Spring[];
  /** Each piece at work (a gear turning, a candle alight), how far it has turned, and what never changes. */
  working: Spring[];
  turns: number[];
  layout: number[];
  focus: { x: Spring; y: Spring };
  glow: Spring[];
  /** The lamp over the shutters, blinking. */
  lamp: Spring;
  /** The flame the girls keep at the foot, and how far up its light has got, in floors. */
  flame: Spring;
  beam: Spring;
  lantern: { x: number; y: number; z: number; shown: Spring };
}

export interface Look {
  /**
   * `zoomTo`, `liftTo` and `lineTo` go to where the camera wants to be at a steady pace; the springs follow them.
   * `lift` is how many pixels the picture has slid down as the camera rose.
   */
  camera: { x: Spring; ppm: Spring; line: Spring; eye: Spring; lift: Spring; toward: number; zoomTo: number; liftTo: number; lineTo: number };
  boat: { buoy: Spring; dip: Spring; tilt: Spring; roll: Spring; yaw: Spring; sail: Spring; billow: Spring; swing: Spring; glow: Spring; beam: Spring; ring: Spring; cold: Spring; y: number; vx: number; accel: number };
  sharks: SharkLook[];
  father: Person;
  twinA: Person;
  twinB: Person;
  mother: pose.Figure;
  mum: Mother;
  wound: { shirt: Spring; cloth: Spring };
  props: Record<Prop, Spring>;
  /** Where the chopping or the pegging has got to, from 0 to 1. */
  cycle: number;
  /** Blankets round the three of them, once she is there. */
  wrap: Spring;
  mate: Mate;
  star: StarLook;
  moon: Moon & { side: 1 | -1 };
  /** The salteña in each one's hand, as much of it as is left. */
  /** The salteña each holds, from whole (1) to eaten, and what she feeds the turtle. */
  meal: { father: Spring; twinA: Spring; twinB: Spring; mother: Spring; greens: Spring };
  /** Seconds each has had theirs. */
  dinner: Record<'father' | 'twinA' | 'twinB' | 'mother', number>;
  creatures: CreatureLook;
  lighthouse: { lit: Spring; crank: number; glow: Spring; beam: number };
  tower: TowerLook;
  dawn: Spring;
  home: {
    shirts: Spring[];
    porch: Spring[];
    fire: Spring;
    chimney: Spring;
    door: Spring;
    oven: Spring;
    saltenas: number;
    /** The clay oven outside, how hot it burns, and the salteñas on the tray she carries. */
    clay: Spring;
    tray: number;
    /** Seconds left of the flare after wood is put in, and how much split wood lies by the block, 0 to 1. */
    stoked: number;
    heap: number;
    turn: Spring;
    /** Whether she has turned the asado this trip, and the seconds left of doing it. */
    turned: number;
    turning: number;
    roast: Spring;
    won: Spring;
    asado: Spring;
    attic: Spring;
    /** The kitchen's shutters, open (1) while she bakes at the window. */
    hatch: Spring;
    snow: Spring;
    board: Spring;
    pot: Spring;
    /** A shirt the gale takes from the line, and how long it has flown. */
    flyer: { x: number; y: number; turn: number; alpha: Spring; time: number };
  };
  /** The skis, the hats against the cold, and how far round the front of the hull he is on the ice. */
  gear: { skis: Spring; hats: Spring; around: Spring };
  /** How far down onto the bare sand she has stepped. */
  wade: Spring;
  /** How far off the line she walks she has stepped: out to the block, or in to the clay oven. */
  aside: Spring;
  /** How far each of the things home grows by has come in, in the order of `GIFTS`. */
  gifts: Spring[];
  /** The dance home: when its tune began, or NaN while there is none, and how far each dancer is in it. */
  dance: Record<Dancer, Dancing> & { since: number };
  /** The round window on her: how open it is, what it last showed, and where it looks. */
  window: { shown: Spring; about: Glimpsed | null; x: number; y: number };
  weather: WeatherLook;
  ready: boolean;
}

export interface Scene {
  view: View;
  /** The game has the window. */
  playing: boolean;
  /** Someone is over the family, the house or the lighthouse. */
  invited: boolean;
}

/** A dancer's share of the dance: how far into it they are, and where it has them. */
export interface Dancing {
  weight: Spring;
  x: number;
  z: number;
  hop: number;
  stride: number;
  /** 1 while they are still running to their place, 0 once they are dancing in it, and the metres still to go. */
  away: number;
  gap: number;
  /** What their joints do in the dance: the picture crosses from where they stand to this by `weight`. */
  angles: Record<pose.Joint, number>;
}
const dancing = (): Dancing => ({ weight: spring(), x: 0, z: 0, hop: 0, stride: 0, away: 0, gap: 0, angles: Object.fromEntries(pose.JOINTS.map((joint) => [joint, 0])) as Record<pose.Joint, number> });
/** Metres a second a dancer can cover to reach their place, and radians a second they can turn. */
const DANCE_PACE = 3;
const DANCE_TURN = 9;

const person = (ashore = 0): Person => ({ figure: pose.newFigure(), ashore: spring(ashore), x: 0, y: 0, stride: 0, seat: { x: spring(), y: spring(), z: spring() }, at: { x: 0, y: 0, z: 0, roll: 0 } });

/** Where each sits or stands: along the boat, above its floor and across it. */
export const SEATS = { father: { x: -0.18, y: 0, z: 0.04 }, twinA: { x: -1.42, y: 0.2, z: 0.02 }, twinB: { x: 1.02, y: 0.2, z: 0.08 }, tend: { x: -0.68, y: 0.12, z: 0.3 } } as const;
/** The floor of the boat, in the boat's own metres. */
export const FLOOR = -0.12;

/**
 * The fastest the camera crosses the sea, in metres a second; and zooms, and slides its waterline. Rising and sinking by
 * the tower it moves the picture at most `CRANE` pixels a second, and never more than `SINK` metres a second.
 */
const PAN = 24;
const ZOOM = 75;
const SLIDE = 200;
const CRANE = 700;
const SINK = 8;
/** Seconds a shark takes to fall back from the hull after a strike. */
const RELEASE_SECONDS = 0.9;

export function newLook(moon: Look['moon'] = { lit: 1, waxing: false, side: 1 }): Look {
  const look: Look = {
    camera: { x: spring(), ppm: spring(40), line: spring(), eye: spring(2.3), lift: spring(), toward: 0, zoomTo: 40, liftTo: 0, lineTo: 0 },
    boat: { buoy: spring(), dip: spring(), tilt: spring(), roll: spring(), yaw: spring(), sail: spring(1), billow: spring(0.5), swing: spring(), glow: spring(1), beam: spring(), ring: spring(1), cold: spring(), y: 0, vx: 0, accel: 0 },
    sharks: Array.from({ length: SHARKS }, (_, index) => ({ yaw: spring(), pitch: spring(), roll: spring(), jaw: spring(), alpha: spring(), z: spring(SHARK.lane), seen: spring(), eyes: spring(), swim: index * 2, x: 0, y: -4, off: { x: spring(), y: spring() }, strike: null, release: null })),
    father: person(),
    twinA: person(),
    twinB: person(),
    mother: pose.newFigure(Math.PI),
    mum: newMother(),
    wound: { shirt: spring(), cloth: spring() },
    props: Object.fromEntries(PROPS.map((prop) => [prop, spring()])) as Record<Prop, Spring>,
    cycle: 0,
    wrap: spring(),
    mate: { time: -1, served: false, shown: spring(), flask: spring(), passed: spring(), at: { x: 0, y: 0, z: 0 }, pot: { x: 0, y: 0, z: 0 } },
    star: { x: 0, y: 0, glow: spring(), sky: spring(), streak: 0, held: spring() },
    moon,
    meal: { father: spring(), twinA: spring(), twinB: spring(), mother: spring(), greens: spring() },
    dinner: { father: 0, twinA: 0, twinB: 0, mother: 0 },
    creatures: newCreatureLook(),
    lighthouse: { lit: spring(), crank: 0, glow: spring(), beam: PLACES.lighthouse },
    gear: { skis: spring(), hats: spring(), around: spring() },
    wade: spring(),
    aside: spring(),
    gifts: GIFTS.map(() => spring()),
    dance: { since: Number.NaN, mother: dancing(), father: dancing(), twinA: dancing(), twinB: dancing() },
    window: { shown: spring(), about: null, x: 0, y: 0 },
    weather: newWeatherLook(),
    tower: {
      cut: spring(),
      gait: spring(),
      rail: spring(1),
      shown: spring(),
      soft: spring(),
      kind: 0,
      floor: 0,
      lock: null,
      solved: 0,
      pieces: Array.from({ length: PIECES }, () => spring()),
      working: Array.from({ length: PIECES }, () => spring()),
      turns: Array.from({ length: PIECES }, () => 0),
      layout: Array.from({ length: LAYOUT }, () => 0),
      focus: { x: spring(), y: spring() },
      glow: Array.from({ length: PIECES }, () => spring()),
      lamp: spring(),
      flame: spring(),
      beam: spring(),
      lantern: { x: 0, y: 0, z: 0, shown: spring() },
    },
    dawn: spring(),
    home: {
      shirts: Array.from({ length: SHIRTS }, (_, index) => spring(index === 0 ? 1 : 0)),
      porch: [spring(), spring(), spring()],
      fire: spring(0.65),
      chimney: spring(0.3),
      door: spring(),
      oven: spring(0.25),
      saltenas: 0,
      clay: spring(),
      tray: 0,
      stoked: 0,
      heap: 0,
      turn: spring(),
      turned: 0,
      turning: 0,
      roast: spring(RAW),
      won: spring(),
      asado: spring(1),
      attic: spring(),
      hatch: spring(),
      snow: spring(),
      board: spring(),
      pot: spring(),
      flyer: { x: 0, y: 0, turn: 0, alpha: spring(), time: 9 },
    },
    ready: false,
  };
  for (const who of ['father', 'twinA', 'twinB'] as const) {
    look[who].seat.x.x = SEATS[who].x;
    look[who].seat.y.x = SEATS[who].y;
    look[who].seat.z.x = SEATS[who].z;
  }
  return look;
}

/** The boat as it lies on the water, without any hop: what a strike is aimed against. */
const afloat = (look: Look, boatX: number): BoatFrame => ({ x: boatX, y: look.boat.buoy.x + look.boat.dip.x, tilt: look.boat.tilt.x, yaw: look.boat.yaw.x, roll: look.boat.roll.x });

/** A place in the boat, as a place in the world. */
export const onBoard = (look: Look, boatX: number, x: number, y: number, z: number): { x: number; y: number; z: number } => boatToWorld({ ...afloat(look, boatX), y: look.boat.y }, x, y, z);

/**
 * Moves a person between their place aboard and their place on land, with a hop between. On land they step off only once
 * turned the way they go, so that nobody is ever seen walking backwards; `towing` skis, the boat takes him.
 */
function place(look: Look, world: World, who: Person, seat: { x: number; y: number; z: number }, land: { x: number; y: number } | null, pace: number, seconds: number, towing = false): { moving: boolean; dir: number } {
  pull(who.seat.x, seat.x, feel(0.7, 0.9), seconds);
  pull(who.seat.y, seat.y, feel(0.7, 0.9), seconds);
  pull(who.seat.z, seat.z, feel(0.7, 0.9), seconds);
  pull(who.ashore, land ? 1 : 0, feel(0.75, 1), seconds);
  const aboard = onBoard(look, world.boat.x, who.seat.x.x, FLOOR + who.seat.y.x, who.seat.z.x);
  const part = clamp(who.ashore.x, 0, 1);

  // While aboard, the place on land waits under their feet; once off, they walk to it.
  if (part < 0.02) {
    who.x = aboard.x;
    who.y = aboard.y;
  }
  const before = who.x;
  const turned = towing || !land || Math.abs(land.x - who.x) <= 0.05 || Math.cos(who.figure.yaw.x) * Math.sign(land.x - who.x) > 0.2 || part < 0.98;
  if (land && turned) {
    who.x = towards(who.x, land.x, pace * seconds);
    who.y = towards(who.y, land.y, pace * seconds);
  }
  const step = who.x - before;
  who.stride += Math.abs(step);
  who.at.x = lerp(aboard.x, who.x, part);
  who.at.y = lerp(aboard.y, who.y, part) + Math.sin(Math.PI * part) * 0.7;
  who.at.z = lerp(aboard.z, 0.25 + seat.z, part);
  who.at.roll = look.boat.tilt.x * (1 - part);
  return { moving: land !== null && Math.abs(land.x - who.x) > 0.05, dir: land && Math.abs(land.x - who.x) > 0.05 ? Math.sign(land.x - who.x) : 0 };
}

const facingYaw = (direction: number) => (direction >= 0 ? 0 : Math.PI);

function stepBoatLook(look: Look, world: World, playing: boolean, seconds: number): void {
  const { boat, time, lantern, phase } = world;
  const { sea } = look.weather;
  const view = look.boat;
  const accel = (boat.vx - view.vx) / seconds;
  view.vx = boat.vx;
  view.accel += (clamp(accel, -20, 20) - view.accel) * Math.min(1, 7 * seconds);

  const aground = phase === 'ashore';
  pull(view.buoy, aground ? -0.14 + sea.tide : waveHeight(boat.x, 0, time, sea), feel(0.5, 0.6), seconds);
  pull(view.dip, boat.hop === 'crouch' || boat.hop === 'settle' ? -0.2 : 0, feel(0.26, 0.45), seconds);
  view.y = view.buoy.x + boat.air + boat.lift + view.dip.x;

  const slope = aground ? 0.09 : Math.atan(waveSlope(boat.x, time, sea)) * 0.85 + clamp(view.accel * 0.011, -0.07, 0.07) + (boat.hop === 'air' ? boat.facing * boat.vy * 0.022 : 0);
  pull(view.tilt, slope, feel(0.55, 0.5), seconds);
  // Heeled by a shark at the rail, and springing back when it lets go.
  const weight = world.sharks.reduce((most, shark) => Math.max(most, shark.mode === 'bite' ? 1 : shark.mode === 'lunge' ? smooth(0.75, 1, shark.time / shark.lunge) * 0.4 : 0), 0);
  pull(view.roll, heelOf(view.yaw.x, weight), feel(0.55, 0.4), seconds);
  pull(view.yaw, boat.facing === 1 ? 0 : Math.PI, feel(1, 0.9), seconds);
  pull(view.sail, boat.lowered && phase !== 'dawn' && phase !== 'morning' ? 0.14 : 1, feel(0.5, 0.8), seconds);
  pull(view.billow, clamp(0.45 + Math.abs(boat.vx) * 0.13 + Math.sin(time * 1.3) * 0.08, 0, 1), feel(0.9, 0.3), seconds);
  pull(view.swing, clamp(-view.accel * 0.06, -0.55, 0.55), feel(1.15, 0.18), seconds);
  pull(view.glow, lantern.dark > 0 ? 0 : 0.5 + (0.5 * lantern.charge) / LIGHT.full, feel(0.4, 1), seconds);
  // A night left half way waits without its lights held out.
  pull(view.beam, playing && lantern.shining ? 1 : 0, feel(0.18, 1), seconds);
  // The ring round the lantern: its charge, or how long until it relights.
  pull(view.ring, lantern.dark > 0 ? 1 - lantern.dark / LIGHT.dark : lantern.charge / LIGHT.full, feel(0.35, 1), seconds);
  pull(view.cold, lantern.dark > 0 ? 1 : 0, feel(0.35, 1), seconds);
}

/** Sets a spring to where a path has put it, keeping its speed for when it takes over again. */
function follow(value: Spring, x: number, seconds: number): void {
  value.v = clamp((x - value.x) / seconds, -10, 10);
  value.x = x;
}

/** The angle reached the short way round from where it is. */
const near = (from: number, to: number) => from + wrapAngle(to - from);

/**
 * The heading to turn to, going round so that the tail swings away from the boat: `beside` is 1 for a shark on our side
 * of it, -1 for one behind.
 */
function turnTo(from: number, heading: number, beside: 1 | -1): number {
  // Heading this way the tail would point at the hull: never turn through it.
  const barred = (-beside * Math.PI) / 2;
  const cut = (angle: number) => barred - ((((barred - angle) % TAU) + TAU) % TAU);
  return from + cut(heading) - cut(from);
}

/** His right forearm, near the hand, where the jaws close. */
function fatherArm(look: Look): { x: number; y: number; z: number } {
  const { figure, at } = look.father;
  return pose.armPoint('father', { x: at.x, y: at.y, z: at.z, yaw: figure.yaw.x, roll: at.roll, joints: (joint) => figure.joints[joint].x }, 1, 0.85);
}

function stepSharkLook(look: Look, world: World, scene: Scene, index: number, seconds: number): void {
  const view = look.sharks[index]!;
  const shark: Shark = world.sharks[index]!;
  const gone = shark.mode === 'gone';
  // One that flees only ever fades: caught by the light as it arrives, it is never seen at all.
  const shown = gone ? 0 : shark.mode === 'flee' ? Math.min(view.alpha.x, clamp(1 - shark.time / 1.6, 0, 1)) : shark.mode === 'approach' ? Math.min(1, shark.time * 2) : 1;
  pull(view.alpha, shown, feel(0.3, 1), seconds);
  // Only light shows what is under the water: the lantern's, the lighthouse's or a fallen star's.
  const swept = world.lighthouse.beam !== null && Math.abs(shark.x - world.lighthouse.beam) < 3;
  const starlit = world.star.state === 'held' && Math.abs(shark.x - world.boat.x) < STAR.light + 3;
  const { tide } = look.weather.sea;
  pull(view.seen, scene.playing && !gone && (shark.inLight || swept || starlit || shark.mode === 'bite') ? 1 : 0, feel(0.22, 1), seconds);
  pull(view.eyes, scene.playing && shark.inLight ? 1 : 0, feel(0.2, 1), seconds);
  if (gone) {
    view.strike = view.release = null;
    return;
  }

  // Unseen, it may be moved anywhere: seen, only by swimming.
  if (view.alpha.x < 0.02 && shark.mode === 'approach') {
    view.yaw.x = shark.side === 1 ? Math.PI : 0;
    view.pitch.x = view.roll.x = view.off.x.x = view.off.y.x = 0;
    view.z.x = SHARK.lane;
    view.strike = view.release = null;
  }
  view.swim += (4.2 + Math.min(Math.hypot(shark.vx, shark.vy), 9) * 1.2) * seconds;

  const frame = afloat(look, world.boat.x);
  const drawn = (): SharkPlace => ({ x: view.x, y: view.y, z: view.z.x, yaw: view.yaw.x, pitch: view.pitch.x, roll: view.roll.x, jaw: view.jaw.x });
  let path: SharkPlace | null = null;
  if (shark.mode === 'lunge' || shark.mode === 'bite') {
    view.strike ??= newStrike(frame, drawn(), shark.side);
    view.release = null;
    const biting = shark.mode === 'bite';
    path = strikeAt(view.strike, biting ? 1 : Math.min(1, shark.time / shark.lunge), frame, world.boat.air, biting ? fatherArm(look) : null, biting ? smooth(0, 0.12, shark.time) : 0);
    // Jaws shut, it shakes its head.
    if (biting) path = { ...path, yaw: path.yaw + Math.sin(shark.time * 34) * 0.07 * smooth(0, 0.1, shark.time), jaw: lerp(1, 0.3, smooth(0, 0.12, shark.time)) };
  } else if (view.strike && (view.release?.seconds ?? 0) < RELEASE_SECONDS) {
    // However it was sent away, it goes back out from the hull before it goes down.
    view.release ??= { at: drawn(), seconds: 0 };
    view.release.seconds += seconds;
    path = releaseAt(view.release.at, view.release.seconds, view.strike.side, view.strike.near, frame);
  } else {
    view.strike = view.release = null;
  }

  if (path) {
    view.x = path.x;
    view.y = path.y;
    follow(view.z, path.z, seconds);
    follow(view.yaw, near(view.yaw.x, path.yaw), seconds);
    follow(view.pitch, path.pitch, seconds);
    follow(view.roll, path.roll, seconds);
    follow(view.jaw, path.jaw, seconds);
    view.off.x = { x: view.x - shark.x, v: 0 };
    view.off.y = { x: view.y - shark.y - tide, v: 0 };
    return;
  }

  // Slowly enough that it swims back to where the rules have it, and never darts there.
  pull(view.off.x, 0, feel(0.95, 1), seconds);
  pull(view.off.y, 0, feel(0.95, 1), seconds);
  view.x = shark.x + view.off.x.x;
  view.y = shark.y + tide + view.off.y.x;
  const swim = Math.abs(shark.vx) > 0.7 ? (shark.vx > 0 ? 0 : Math.PI) : Math.round(view.yaw.x / Math.PI) * Math.PI;
  pull(view.yaw, turnTo(view.yaw.x, swim, view.z.x > 0.2 ? 1 : -1), feel(0.6, 0.95), seconds);
  const climb = Math.atan2(shark.vy, Math.abs(shark.vx) + 0.6);
  const pitch = shark.mode === 'fall' ? clamp(climb, -1.15, 0.45) : clamp(Math.atan2(shark.vy, Math.abs(shark.vx) + 3) * 0.8, -0.5, 0.5);
  pull(view.pitch, pitch, feel(0.3, 0.9), seconds);
  pull(view.roll, shark.mode === 'fall' ? 0.5 : 0, feel(0.45, 0.8), seconds);
  const open = shark.mode === 'stalk' ? 0.14 : shark.mode === 'circle' ? 0.08 : 0;
  pull(view.jaw, open, feel(shark.mode === 'fall' ? 0.16 : 0.22, 0.85), seconds);
  // Still near the surface on our side, it stays out there until it is deep enough to pass under the boat.
  pull(view.z, view.z.x > 0.2 && view.y > -3 ? 1.75 : SHARK.lane, feel(0.8, 1), seconds);
}

/** What calls the mother from her work. */
function errandOf(world: World, scene: Scene, mum: Mother): Errand {
  const { phase, since, paper, wound, star } = world;
  if (phase === 'washing' || phase === 'ashore') return 'comfort';
  // Home and the dancing done, she sees to everyone, and then they eat together by the fire.
  if (phase === 'morning' && since > DANCE_ON) return afterDance(mum, world.aboard.turtle);
  if (phase === 'dawn' || phase === 'morning') return 'meet';
  // Shown sending it, she goes on with it for as long as the window is open: from the block it is a run to the water.
  const { about, left } = world.glimpse;
  if (playable(phase) && (paper.mode === 'waiting' || (paper.mode === 'flying' && paper.time < 1.6) || (about === 'send' && left > 0))) return 'send';
  // Shown at the wood, or putting the house back as it was, she is not called from it.
  if (about !== 'wood' && about !== 'return' && mum.routine !== 'after' && !(phase === 'back' && mum.asadoIn)) {
    if (playable(phase) && wound.hits > 0 && world.time - wound.since < 3.5) return 'alarm';
    if (phase === 'boarding' || (phase === 'back' && since < 3.5)) return 'cheer';
    if (playable(phase) && (star.state === 'crossing' || star.state === 'falling')) return 'point';
  }
  if (phase === 'out' && since < 3) return 'greet';
  if (scene.invited) return 'wave';
  return null;
}

/** How done the asado is as it is put on, how done when she turns it, and the seconds the turn takes. */
const RAW = 0.15;
const TURNING = { at: 0.72, after: 1.5, taking: 1.1 };

/** It cooks as the night goes: put on as they leave, ready as they get home. */
export function roastOf(world: World): number {
  const { phase, boat } = world;
  const gone = clamp((boat.x - PLACES.mooring) / (PLACES.dock - PLACES.mooring), 0, 1);
  if (phase === 'moored') return RAW;
  if (phase === 'out') return lerp(RAW, 0.5, gone);
  if (phase === 'lamp' || phase === 'boarding') return 0.55;
  if (phase === 'back') return lerp(0.95, 0.58, gone);
  return 1;
}

/** How far towards us the line she walks along lies, and the seconds the oven flares after wood is put in. */
const WALKWAY = -0.1;
/** A little in front of the block, so that the axe in her right hand meets the log. */
const CHOP_AHEAD = 0.15;
const STOKED = 5;
/** How far before the wood's stretch of the course she sets off for the block, in metres. */
const WOOD_AHEAD = 20;

/** Where she stands: on the ground, down on the bare sand, off to the block or the oven, or in and out of the kitchen. */
export const motherAt = (look: Pick<Look, 'mum' | 'wade' | 'aside' | 'dance'>, ground: number): { x: number; y: number; z: number } => {
  const { mum } = look;
  if (mum.indoor > 0.001) return onTheWay(mum.indoor);
  const wade = clamp(look.wade.x, 0, 1);
  const { weight, z, hop } = look.dance.mother;
  const danced = clamp(weight.x, 0, 1);
  return { x: mum.x, y: lerp(ground, homeHeight(mum.x, 1), wade) + hop * danced, z: lerp(lerp(WALKWAY, 1, wade) + look.aside.x, z, danced) };
};

/** How she feels about what has her busy. */
function herMood(errand: Errand, task: Task | null, chore: Chore): pose.Mood {
  if (errand === 'alarm') return 'scared';
  if (errand === 'comfort') return 'worried';
  if (errand !== null) return 'happy';
  if (task === 'watch') return 'worried';
  if (task === 'bringIn' || task === 'shelter' || task === 'saveAsado' || task === 'shovel') return 'straining';
  return !task && chore === 'chopping' ? 'straining' : 'calm';
}

/** Her poses at each task of a weather. */
function taskPose(task: Task, time: number, into: number): pose.Angles {
  if (task === 'bringIn') return pose.pegging((into / 1.4) % 1);
  if (task === 'shelter') return pose.sheltering;
  if (task === 'watch') return pose.lampHigh;
  if (task === 'mussels') return pose.gathering(time);
  if (task === 'setOut') return pose.turningStake;
  if (task === 'hang') return pose.pegging((into / 1.4) % 1);
  if (task === 'saveAsado') return into < TASK_SECONDS.saveAsado / 2 ? pose.turningStake : pose.carrying(into * 6);
  if (task === 'indoors') return pose.kneading(time);
  if (task === 'shovel') return pose.shovelling((into / 1.5) % 1);
  if (task === 'feed') return pose.kneeling(0.34);
  return pose.stirring(time);
}

function stepMum(look: Look, world: World, scene: Scene, seconds: number, random: () => number): void {
  const mum = look.mum;
  const { weather, phase, course, glimpse } = world;
  // She finishes with the wood before she sees to the weather.
  const weathering = playable(phase) && stirring(weather) && glimpse.about !== 'wood';
  // What was taken in against a flood or a storm goes back out once they are clear of it, on the way home.
  const putting = phase === 'back' && (mum.asadoIn || (mum.routine === 'after' && mum.shirts < SHIRTS));
  const routine = !scene.playing ? null : weathering ? weather.kind : putting ? 'after' : null;
  mum.turnDue = !look.home.turned && look.home.roast.x > TURNING.at;
  mum.oven = isWon('oven', world.memory.trips);
  // On the crossing with the wood she is at the block when the window opens on her, and then takes it to burn.
  if (scene.playing && playable(phase) && woodLeg(course) && course.far >= COURSE.interlude - WOOD_AHEAD && course.far < COURSE.interlude && !mum.errand && !routine) toBlock(mum);
  mum.turtleBeached = look.creatures.turtle.beached;
  stepMother(mum, errandOf(world, scene, mum), seconds, random, routine);
  // Whatever else she has turned to meanwhile, she is shown at the wood: after any errand's end has picked her a chore.
  if (glimpse.about === 'wood' && look.window.about !== 'wood') {
    toBlock(mum);
    enoughWood(mum);
  }
  const task = taskOf(mum);
  const figure = look.mother;
  const t = mum.time;
  let angles: pose.Angles;
  let yaw = facingYaw(mum.facing);
  const stride = mum.stride * 3.6;

  const busy = mum.errand === null && !mum.walking && !task;
  // Held where it was while she is away from the block or the line, so nothing on them jumps.
  if (busy && (mum.chore === 'washing' || mum.chore === 'chopping')) {
    const due = (t / (mum.chore === 'washing' ? PEG_SECONDS : CHOP_SECONDS)) % 1;
    // A chore begun where she already stands starts over: it catches up going forward, never leaping.
    const ahead = (due - look.cycle + 1) % 1;
    look.cycle = ahead < 0.02 ? due : (look.cycle + Math.min(ahead, 0.04)) % 1;
  }
  // Once in the night, when the bone side is done.
  if (busy && mum.chore === 'asado' && mum.turnDue && mum.time > TURNING.after) Object.assign(look.home, { turned: 1, turning: TURNING.taking });
  look.home.turning = Math.max(0, look.home.turning - seconds);
  const turning = busy && mum.chore === 'asado' && look.home.turning > 0;

  if (mum.errand === 'greet' || mum.errand === 'wave') {
    const waving = mum.errand === 'greet' || mum.errandTime % 3.4 < 1.9;
    angles = mum.walking ? pose.walking(stride) : waving ? pose.waving(world.time) : pose.STAND;
    yaw = 0;
  } else if (mum.errand === 'meet') {
    angles = mum.walking ? pose.walking(stride, true) : pose.embracing;
  } else if (mum.errand === 'comfort') {
    angles = mum.walking ? pose.carrying(stride) : pose.embracing;
  } else if (mum.errand === 'feast') {
    // What is left on the tray goes with her to her place.
    const tray = mum.served === SERVING.length && !mum.dined;
    angles = !mum.walking ? pose.eating(world.time + 2, 0.45) : tray ? pose.withTray(pose.walking(stride)) : pose.walking(stride);
  } else if (mum.errand === 'asado') {
    angles = !mum.walking ? pose.turningStake : mum.asadoIn ? pose.carrying(stride) : pose.walking(stride);
  } else if (mum.errand === 'turtle') {
    angles = mum.walking ? pose.walking(stride) : mum.errandTime > 0 ? pose.feeding(world.time) : pose.STAND;
  } else if (mum.errand === 'saltenas') {
    angles = mum.walking ? pose.walking(stride) : pose.kneading(world.time);
    // At the table under the window, turned our way.
    if (!mum.walking) yaw = -Math.PI / 2;
  } else if (mum.errand === 'serve') {
    angles = mum.walking ? pose.withTray(pose.walking(stride)) : pose.withTray(pose.STAND, 1);
  } else if (mum.errand === 'hang') {
    angles = mum.walking ? pose.walking(stride) : pose.pegging((mum.errandTime / 1.4) % 1);
  } else if (mum.errand === 'alarm') {
    angles = mum.walking ? pose.lighting(stride, true) : pose.lampHigh;
  } else if (mum.errand === 'cheer') {
    angles = mum.walking ? pose.walking(stride, true) : pose.cheering(world.time);
  } else if (mum.errand === 'point') {
    angles = mum.walking ? pose.walking(stride, true) : pose.pointing;
  } else if (mum.errand === 'send') {
    angles = mum.walking ? pose.carrying(stride) : pose.releasing(Math.min(1, mum.errandTime / 1.1));
  } else if (task) {
    angles = mum.walking ? ((task === 'saveAsado' || task === 'setOut') && mum.asadoIn ? pose.carrying(stride) : pose.walking(stride, mum.routine === 'hurricane')) : taskPose(task, world.time, mum.taskTime);
    if (task === 'indoors' && !mum.walking) yaw = -Math.PI / 2;
  } else if (mum.chore === 'porch') {
    angles = pose.lighting(stride, mum.walking);
  } else if (mum.walking) {
    angles = mum.chore === 'stoke' ? pose.withArmful(pose.walking(stride)) : pose.walking(stride);
  } else if (mum.chore === 'washing') angles = pose.pegging(look.cycle);
  else if (mum.chore === 'gather') angles = pose.gathering(world.time);
  else if (mum.chore === 'stoke') angles = pose.stoking;
  else if (mum.chore === 'chopping') angles = pose.chopping(look.cycle);
  else if (mum.chore === 'asado') {
    angles = turning ? pose.turningStake : pose.basting(t);
    // The cross stands behind the fire: she turns in towards it.
    yaw += 0.4 * mum.facing;
  }
  else if (mum.chore === 'baking') {
    angles = pose.kneading(t);
    // At the table under the window, turned our way.
    yaw = -Math.PI / 2;
  } else {
    const strike = mum.length - FISHING.strike;
    const reel = mum.length - FISHING.reel;
    angles = t < FISHING.cast ? pose.casting(t) : t < strike ? pose.angling(t) : t < reel ? pose.striking : pose.reeling(t);
  }
  // Going in or coming out, she faces the way she walks.
  if (mum.walking && mum.indoor > 0.001 && mum.indoor < KITCHEN_METRES - 0.001) {
    const goingIn = mum.errand === 'saltenas' || (mum.errand === null && (task === 'indoors' || mum.chore === 'baking'));
    yaw = onTheWay(mum.indoor).yaw + (goingIn ? 0 : Math.PI);
  }
  pose.move(figure, angles, seconds);
  pose.turn(figure, yaw, seconds);
  const basting = busy && mum.chore === 'asado';
  pose.express(figure, herMood(mum.errand, task, mum.chore), basting ? { x: 0.3 * Math.sin(world.time * 0.8), y: -0.6 } : { x: 0.4 * Math.sin(world.time * 0.31 + 2), y: 0.2 * Math.sin(world.time * 0.19) }, seconds);
  // Gathering mussels, or feeding the turtle, she goes down to the water's side of the shore.
  pull(look.wade, (task === 'mussels' || mum.errand === 'turtle') && !mum.walking ? 1 : 0, feel(1.2, 1), seconds);
  const atBlock = busy && (mum.chore === 'chopping' || mum.chore === 'gather');
  const atOven = busy && mum.chore === 'stoke' && mum.oven;
  pull(look.aside, (atBlock ? BLOCK_Z + CHOP_AHEAD : atOven ? AT_OVEN.z : WALKWAY) - WALKWAY, feel(0.7, 1), seconds);
  const at = motherAt(look, groundAt(mum.x));
  pose.trail(figure, at.x, at.y, seconds);

  const show = (prop: Prop, on: boolean) => pull(look.props[prop], on ? 1 : 0, feel(0.35, 1), seconds);
  show('rod', busy && mum.chore === 'fishing');
  show('axe', busy && mum.chore === 'chopping');
  show('basket', mum.errand === 'hang' || (mum.errand === null && (task ? task === 'bringIn' || task === 'hang' || task === 'mussels' : mum.chore === 'washing')));
  show('shirt', (busy && mum.chore === 'washing' && look.cycle > 0.25 && look.cycle < 0.72) || ((task === 'bringIn' || task === 'hang' || mum.errand === 'hang') && !mum.walking));
  show('taper', mum.errand === null && !task && mum.chore === 'porch');
  show('blanket', mum.errand === 'comfort');
  show('brush', busy && mum.chore === 'asado' && !turning);
  show('dough', (busy && mum.chore === 'baking') || (mum.errand === 'saltenas' && !mum.walking));
  // Out of the kitchen on the tray, round to each of them, and to her own place.
  show('tray', mum.errand === 'serve' || (mum.errand === 'feast' && mum.served === SERVING.length && !mum.dined && mum.walking));
  // The armful is taken up as she gathers, and goes with her until it is half put in.
  show('wood', mum.errand === null && !task && ((mum.chore === 'gather' && !mum.walking && mum.time > GATHER_SECONDS / 2) || (mum.chore === 'stoke' && mum.time < STOKE_SECONDS / 2)));
  show('lamp', mum.errand === 'alarm' || task === 'watch' || (mum.routine === 'high' && task === 'indoors'));
  show('shovel', task === 'shovel');
  show('lantern', mum.errand === 'send' && mum.errandTime < 1);
  show('boots', mum.routine === 'low' && mum.errand === null);
  show('shawl', mum.routine === 'ice');
  show('spoon', task === 'brew' && !mum.walking);
  const reeling = busy && mum.chore === 'fishing' && t > mum.length - FISHING.reel;
  show('fish', reeling && mum.caught);
  // The line runs out on the cast and comes back on the reel.
  const out = busy && mum.chore === 'fishing' ? smooth(0.75, 1.5, t) * (1 - smooth(mum.length - FISHING.reel, mum.length - 0.1, t)) : 0;
  pull(look.props.cast, out, feel(0.25, 1), seconds);

  stepMeal(look, seconds);
  stepHomeLook(look, world, seconds);
  stepWindow(look, world, scene, seconds);
}

/** Seconds a salteña lasts in the hand, and how fast they come off the counter and the tray. */
const SALTENA_SECONDS = 30;
const SALTENAS = 5;

/** Who holds a salteña, how much of it is left, how many are still on the tray, and the turtle's greens. */
function stepMeal(look: Look, seconds: number): void {
  const { mum, meal, dinner, home } = look;
  const served = SERVING.slice(0, mum.served).map(({ who }) => who);
  const sat = mum.errand === 'feast' && mum.served === SERVING.length && !mum.walking;
  for (const who of ['father', 'twinA', 'twinB', 'mother'] as const) {
    const has = who === 'mother' ? sat : served.includes(who);
    if (has) dinner[who] += seconds;
    pull(meal[who], has ? clamp(1 - dinner[who] / SALTENA_SECONDS, 0, 1) : 0, feel(0.35, 1), seconds);
  }
  pull(meal.greens, mum.errand === 'turtle' && mum.errandTime < FEED_SECONDS - 0.3 ? 1 : 0, feel(0.4, 1), seconds);
  // Hers comes off the tray as she sits down with it.
  const onTray = mum.baked ? SALTENAS - served.length - (dinner.mother > 0 ? 1 : 0) : 0;
  home.tray = towards(home.tray, onTray, 3 * seconds);
}

/** The house as the weather and she have left it. */
function stepHomeLook(look: Look, world: World, seconds: number): void {
  const { home, mum } = look;
  const task = taskOf(mum);
  const busy = mum.errand === null && !mum.walking && !task;
  // After the dance she folds them at the same window, only quicker.
  const folding = mum.errand === 'saltenas' && !mum.walking;
  const baking = folding || (busy && mum.chore === 'baking');
  const ice = iceOf(world.weather);
  // Flooded or blown out, the fire dies; fed, sheltered or basting, it burns up.
  const out = mum.asadoIn && (mum.routine === 'high' || mum.routine === 'hurricane');
  // The split wood lies by the block, more at each blow, until she takes it up.
  const cut = busy && mum.chore === 'chopping' ? Math.floor(mum.time / CHOP_SECONDS) / 3 : 0;
  const taken = !mum.chopped || mum.chore === 'stoke' || (busy && mum.chore === 'gather' && mum.time > GATHER_SECONDS / 2);
  home.heap = towards(home.heap, taken ? 0 : Math.min(1, Math.max(home.heap, cut)), 2 * seconds);
  // Wood put in flares up: in the clay oven, or on the asado's fire before there is one.
  home.stoked = busy && mum.chore === 'stoke' && mum.time > STOKE_SECONDS / 2 ? STOKED : Math.max(0, home.stoked - seconds);
  const fed = home.stoked > 0;
  pull(home.clay, fed && mum.oven ? 1 : 0, feel(0.9, 1), seconds);
  const fire = out ? (mum.routine === 'high' ? 0 : 0.12) : task === 'feed' || (mum.routine === 'ice' && mum.step > 0) ? 1 : (mum.chore === 'asado' && busy) || (fed && !mum.oven) ? 1 : 0.65;
  pull(home.fire, fire, feel(1.6, 1), seconds);
  pull(home.roast, roastOf(world), feel(4, 1), seconds);
  pull(home.chimney, baking || mum.routine === 'ice' ? 1 : 0.3, feel(2.5, 1), seconds);
  pull(home.turn, home.turned * Math.PI, feel(TURNING.taking, 0.9), seconds);
  pull(home.door, mum.indoor > 0.3 && mum.indoor < KITCHEN_METRES - 1 ? 1 : 0, feel(0.5, 1), seconds);
  pull(home.oven, baking ? 1 : 0.25, feel(1.5, 1), seconds);
  // The salteñas appear one by one as she folds them, and are eaten slowly after.
  // Taken onto the tray, they are gone from the counter at once.
  home.saltenas = towards(home.saltenas, baking ? SALTENAS : 0, seconds * (folding ? 1.1 : baking ? 0.55 : mum.errand === 'serve' ? 3 : 0.07));
  home.shirts.forEach((shirt, index) => pull(shirt, mum.shirts > index ? 1 : 0, feel(0.45, 0.7), seconds));
  home.porch.forEach((lamp, index) => pull(lamp, mum.lamps > index ? 1 : 0, feel(0.6, 1), seconds));
  // A lantern stands on the jetty for every trip won.
  pull(home.won, world.night - 1, feel(1.2, 1), seconds);
  pull(home.asado, mum.asadoIn ? 0 : 1, feel(0.6, 1), seconds);
  pull(home.attic, mum.routine && task === 'indoors' && !mum.walking ? 1 : 0, feel(0.9, 1), seconds);
  // She opens the kitchen's from inside once she is at the window to bake, and closes them as she leaves.
  pull(home.hatch, mum.indoor >= KITCHEN_METRES - 0.05 && !task && (folding || (mum.errand === null && mum.chore === 'baking')) ? 1 : 0, feel(0.7, 0.8), seconds);
  pull(home.snow, ice, feel(2, 1), seconds);
  pull(home.board, mum.sheltered ? 1 : 0, feel(0.5, 0.8), seconds);
  pull(home.pot, mum.routine === 'ice' && (mum.step === 2 || home.pot.x > 0.5) ? 1 : 0, feel(0.6, 1), seconds);

  // In a gale one shirt tears loose as she takes them in, and goes over the sea.
  const { flyer } = home;
  if (mum.routine === 'hurricane' && task === 'bringIn' && !mum.walking && flyer.time > 8) Object.assign(flyer, { time: 0, x: PLACES.line + 0.2, y: BEACH + 1.3, turn: 0 });
  flyer.time += seconds;
  if (flyer.time < 4) {
    flyer.x += (1.5 + flyer.time * 2.4) * seconds;
    flyer.y += (Math.sin(flyer.time * 2.6) * 1.2 + 0.5) * seconds;
    flyer.turn += 4.5 * seconds;
  }
  pull(flyer.alpha, flyer.time < 3.4 ? 1 : 0, feel(0.5, 1), seconds);
}

/** Where the pupils go to see something `along` metres up or down the sea from them, and `up` from level (-1 to 1). */
function gazeAt(who: Person, along: number, up: number): pose.Gaze {
  const head = who.figure.yaw.x + pose.headTurn(who.figure.yaw.x);
  return { x: Math.sign(along) * Math.sin(head) * 1.8, y: up };
}

/** The round window on her, open for as long as the rules have it. */
function stepWindow(look: Look, world: World, scene: Scene, seconds: number): void {
  const { window: round, mum } = look;
  round.about = world.glimpse.about;
  pull(round.shown, scene.playing && world.glimpse.left > 0 ? 1 : 0, feel(0.6, 0.85), seconds);
  const at = motherAt(look, groundAt(mum.x));
  // It keeps on her, moving no faster than she does.
  if (round.shown.x < 0.02) Object.assign(round, { x: at.x, y: at.y + 1 });
  else {
    round.x = towards(round.x, at.x, 6 * seconds);
    round.y = towards(round.y, at.y + 1, 3 * seconds);
  }
}

/** Seconds from pouring the mate to putting it away, and when it changes hands. */
const MATE = { length: 6.2, pour: 1.2, offer: 2.4, take: 3.1, back: 4.7, returned: 5.4 } as const;

function stepMate(look: Look, world: World, seconds: number): void {
  const { mate } = look;
  const busy = !playable(world.phase) || world.boat.hop !== 'none' || stirring(world.weather) || world.sharks.some((shark) => hunting(shark.mode) || shark.mode === 'bite');
  if (!playable(world.phase)) mate.served = false;
  if (mate.time < 0) {
    // Once on each crossing, in the calm after leaving.
    if (!mate.served && !busy && atSea(world.boat.x) && world.course.scene === 'calm' && world.course.far > 1.5) {
      mate.time = 0;
      mate.served = true;
    }
  } else {
    mate.time += seconds;
    // Anything that shows up, and it is put away.
    if (mate.time > MATE.length || busy) mate.time = -1;
  }
  const t = mate.time;
  pull(mate.shown, t >= 0 && t < MATE.length - 0.35 ? 1 : 0, feel(0.3, 1), seconds);
  pull(mate.flask, t >= 0 && t < MATE.pour ? 1 : 0, feel(0.3, 1), seconds);
  pull(mate.passed, t >= MATE.take && t < MATE.returned ? 1 : 0, feel(0.4, 1), seconds);
  const hand = (who: Person, kind: 'father' | 'twin', side: 1 | -1) =>
    pose.armPoint(kind, { x: who.at.x, y: who.at.y, z: who.at.z, yaw: who.figure.yaw.x, roll: who.at.roll, joints: (joint) => who.figure.joints[joint].x }, side);
  const [his, hers] = [hand(look.father, 'father', 1), hand(look.twinB, 'twin', 1)];
  const part = clamp(mate.passed.x, 0, 1);
  mate.at = { x: lerp(his.x, hers.x, part), y: lerp(his.y, hers.y, part) + 0.02, z: lerp(his.z, hers.z, part) };
  mate.pot = hand(look.father, 'father', -1);
}

function stepStarLook(look: Look, world: World, scene: Scene, seconds: number): void {
  const { star } = world;
  const view = look.star;
  const on = scene.playing && playable(world.phase);
  const water = waveHeight(star.x, 0, world.time, look.weather.sea);
  if (on && star.state === 'crossing') view.streak = star.time / STAR.crossing;
  if (on && star.state === 'falling') {
    const part = Math.min(1, star.time / STAR.falling) ** 1.6;
    view.x = star.x + (1 - part) * 7;
    view.y = lerp(12, water + 0.18, part);
  }
  if (on && star.state === 'floating') {
    view.x = star.x;
    view.y = water + 0.18;
  }
  // It brightens as it falls, so that it is never seen where it was not.
  const glow = !on ? 0 : star.state === 'falling' ? smooth(0, 0.35, star.time) : star.state === 'floating' ? 1 - smooth(STAR.floating - 1.2, STAR.floating, star.time) * 0.85 : 0;
  pull(view.sky, on && star.state === 'crossing' && star.time < STAR.crossing - 0.15 ? smooth(0, 0.2, star.time) : 0, feel(0.25, 1), seconds);
  pull(view.glow, glow, feel(0.3, 1), seconds);
  pull(view.held, on && star.state === 'held' ? 1 - smooth(STAR.held - 1.2, STAR.held, star.time) : 0, feel(0.35, 1), seconds);
}

/** The lighthouse's doorway. */
const DOOR = { x: PLACES.lighthouse + 0.1, z: 0.25 + SEATS.father.z } as const;

/** Where he is in the tower: in through the door to the foot of the stair below 0, then up it. */
function towerPlace(climb: number): Place {
  if (climb >= 0) return stairAt(climb);
  const foot = stairAt(0);
  const part = climb + 1;
  const yaw = Math.atan2(DOOR.z - foot.z, foot.x - DOOR.x);
  return { x: lerp(DOOR.x, foot.x, part), y: lerp(groundAt(DOOR.x), foot.y, smooth(0.2, 0.8, part)), z: lerp(DOOR.z, foot.z, part), yaw };
}

/** A piece's setting as a number to spring to. */
const pieceTarget = (lock: Lock, piece: number, from: number): number => (piece < piecesOf(lock) ? settingOf(lock, piece, from) : 0);
/** Radians a working piece turns each second, and the seconds a solved lock stays up. */
const TURN_RATE = 2;
const SOLVED_SECONDS = 1.1;

function stepTowerLook(look: Look, world: World, scene: Scene, seconds: number): void {
  const { tower, phase } = world;
  const view = look.tower;
  const open = scene.playing && ((phase === 'lamp' && world.since >= DISEMBARK_SECONDS) || (phase === 'boarding' && world.since < CLIMB.look));
  pull(view.cut, open ? 1 : 0, feel(1.1, 1), seconds);
  pull(view.flame, open || (scene.playing && world.lighthouse.lit) ? 1 : 0, feel(0.8, 1), seconds);
  pull(view.beam, open ? (world.lighthouse.lit ? FLOORS : tower.open) : 0, feel(0.9, 1), seconds);

  const lock = open && phase === 'lamp' ? tower.lock : null;
  // While something is to be solved, a lock or the day's word, the lens leaves only that sharp.
  const word = open && phase === 'lamp' && tower.bar === 'word' && tower.open === 0 && tower.climb >= 0;
  pull(view.soft, lock || word ? 1 : 0, feel(0.6, 1), seconds);
  if (lock && lock !== view.lock) {
    // A new one comes up behind a panel that cannot be seen yet: it starts as it is.
    view.lock = lock;
    view.kind = lock.kind === 'shutters' ? 1 : lock.kind === 'gears' ? 2 : 3;
    view.floor = tower.open;
    view.pieces.forEach((piece, index) => Object.assign(piece, { x: pieceTarget(lock, index, 0), v: 0 }));
    view.working.forEach((piece, index) => Object.assign(piece, { x: index < piecesOf(lock) ? workingOf(lock, index) : 0, v: 0 }));
    view.turns.fill(0);
    view.layout = layoutOf(lock);
    const at = focusOf(lock, tower.chosen);
    Object.assign(view.focus.x, { x: at.x, v: 0 });
    Object.assign(view.focus.y, { x: at.y, v: 0 });
    for (const glow of view.glow) Object.assign(glow, { x: 0, v: 0 });
  }
  const held = view.lock;
  if (held) {
    view.pieces.forEach((piece, index) => pull(piece, pieceTarget(held, index, piece.x), feel(0.45, 0.85), seconds));
    view.working.forEach((piece, index) => {
      pull(piece, index < piecesOf(held) ? workingOf(held, index) : 0, feel(0.5, 1), seconds);
      view.turns[index]! += Math.max(0, piece.x) * TURN_RATE * seconds;
    });
  }
  if (lock) {
    const at = focusOf(lock, tower.chosen);
    pull(view.focus.x, at.x, feel(0.3, 1), seconds);
    pull(view.focus.y, at.y, feel(0.3, 1), seconds);
  }
  view.glow.forEach((glow, index) => {
    const on = !lock || index >= piecesOf(lock) ? 0 : tower.glimmer === index ? 0.6 + 0.4 * Math.sin(world.time * 6) : tower.chosen === index ? 0.55 : 0;
    pull(glow, on, feel(0.25, 1), seconds);
  });
  // Opened, the lock stays up a moment as it was solved, while he steps on up the stair.
  view.solved = lock ? SOLVED_SECONDS : Math.max(0, view.solved - seconds);
  pull(view.shown, lock || (open && view.solved > 0) ? 1 : 0, feel(0.5, 1), seconds);
  pull(view.lamp, lock?.kind === 'shutters' && blinking(lock.signal, world.time) ? 1 : 0, feel(0.2, 1), seconds);
}

function stepFamily(look: Look, world: World, scene: Scene, seconds: number): void {
  const { phase, boat, time, since, tower } = world;
  const { father, twinA, twinB, wound, lighthouse, gear } = look;
  const { weather } = world;
  const { sea } = look.weather;
  const skiing = playable(phase) && iceOf(weather) > 0.5;
  const storm = raging(weather) && (weather.kind === 'waves' || weather.kind === 'hurricane');
  const menaced = weather.orca.mode === 'warn' || weather.orca.mode === 'breach';
  pull(gear.skis, skiing ? 1 : 0, feel(0.5, 1), seconds);
  pull(gear.hats, iceOf(weather) > 0.3 ? 1 : 0, feel(0.5, 0.8), seconds);
  // Inside the tower: from the step in at its door until he is out of it again.
  const inside = (phase === 'lamp' || phase === 'boarding') && tower.climb > -0.999;
  /** On his way up the stair. Down, he goes where nobody sees. */
  const climbing = phase === 'lamp' && tower.climb < tower.open;
  const hopStage = boat.hop;
  const boats = world.sharks;
  const biting = boats.some((shark) => shark.mode === 'bite');
  // What is coming up beside them: he keeps it off with his arm over the side, and the girls pull away from it.
  const coming = biting || boats.some((shark) => shark.mode === 'lunge' && shark.time / shark.lunge > 0.3);
  const fending = biting || (coming && hopStage === 'none');
  const side = Math.cos(look.boat.yaw.x) >= 0 ? 1 : -1;
  const { mate } = look;
  const sharing = mate.time >= 0 && !coming;
  const bitten = world.wound.hits > 0 && time - world.wound.since < 3.2 && (playable(phase) || phase === 'lamp');
  const tended = world.wound.hits > 0 && time - world.wound.since > 0.6 && time - world.wound.since < 3.2 && playable(phase) && !skiing;
  const hunted = menaced || boats.some((shark) => shark.mode === 'lunge' || shark.mode === 'bite' || shark.mode === 'stalk' || shark.mode === 'dive');
  const facing = facingYaw(boat.facing);

  // Where each should be: aboard, or somewhere on land.
  let fatherLand: { x: number; y: number } | null = null;
  let twinALand: { x: number; y: number } | null = null;
  let twinBLand: { x: number; y: number } | null = null;
  const off = (x: number) => ({ x, y: groundAt(x) });
  if (phase === 'lamp' || (phase === 'boarding' && inside)) {
    fatherLand = off(DOOR.x);
    twinALand = off(PLACES.crank - 0.55);
    twinBLand = off(PLACES.crank + 0.55);
  } else if (phase === 'boarding') {
    // Across to the boat, then aboard.
    if (since < BOARD_SECONDS - 1.1) {
      fatherLand = off(PLACES.pier - 0.2);
      twinALand = off(PLACES.pier + 0.2);
      twinBLand = off(PLACES.pier + 0.7);
    }
  } else if (phase === 'morning' || (phase === 'dawn' && since > 1.6)) {
    fatherLand = off(PLACES.jettyEnd - 0.1);
    twinALand = off(PLACES.beach + 0.35);
    twinBLand = off(PLACES.beach + 1.05);
  } else if (phase === 'ashore') {
    fatherLand = off(-0.9);
    twinALand = off(-1.75);
    twinBLand = off(-0.15);
  }
  // Frozen, he goes ahead on skis and tows them; he jumps as the boat does.
  if (skiing) {
    const x = boat.x + boat.facing * SKI.ahead;
    fatherLand = { x, y: waveHeight(x, 0, time, sea) + boat.air };
  }

  // By the fire after, sitting round it to eat.
  if (phase === 'morning' && since > DANCE_ON) {
    fatherLand = off(DINNER.father);
    twinALand = off(DINNER.twinA);
    twinBLand = off(DINNER.twinB);
  }

  const walker = (who: Person, seat: { x: number; y: number; z: number }, land: { x: number; y: number } | null) =>
    place(look, world, who, seat, land, skiing && who === father ? 12 : phase === 'dawn' ? 3 : 6, seconds, skiing && who === father);
  const back = coming && playable(phase) ? -side * 0.2 : null;
  const dad = walker(father, fending && playable(phase) ? { x: SEATS.father.x + 0.12, y: 0, z: side * 0.36 } : SEATS.father, fatherLand);
  const green = walker(twinA, back === null ? SEATS.twinA : { ...SEATS.twinA, z: back }, twinALand);
  // To take the mate she scoots along the thwart towards him.
  const amberSeat = tended ? { ...SEATS.tend, z: side * SEATS.tend.z } : back !== null ? { ...SEATS.twinB, z: back } : sharing && mate.time > MATE.pour ? { ...SEATS.twinB, x: 0.68 } : SEATS.twinB;
  const amber = walker(twinB, amberSeat, twinBLand);
  // Passing in front of the hull, not through it, as the skis come round.
  pull(gear.around, skiing && Math.abs(father.at.x - boat.x) < 2.6 ? 1 : 0, feel(0.5, 1), seconds);
  father.at.z += clamp(gear.around.x, 0, 1) * 1.1;
  // In the tower his place is the stair's, not the ground's.
  const onTower = towerPlace(tower.climb);
  if (inside) {
    const part = clamp((tower.climb + 1) * 4, 0, 1);
    father.at.x = lerp(father.at.x, onTower.x, part);
    father.at.y = lerp(father.at.y, onTower.y, part);
    father.at.z = lerp(father.at.z, onTower.z, part);
    father.at.roll *= 1 - part;
    // Standing on a landing he keeps far enough out to be clear of the lock's panel; at the top, out on the gallery.
    const landing = Math.round(clamp(tower.climb, 0, FLOORS));
    const out = stairAt(landing).x - PLACES.lighthouse;
    const still = (1 - smooth(0, 0.25, Math.abs(tower.climb - landing))) * (1 - clamp(look.tower.gait.x, 0, 1));
    const wanted = landing === FLOORS ? GALLERY_SPOT.out : PANEL.size / 2 + 0.24;
    father.at.x += Math.sign(out) * Math.max(0, wanted - Math.abs(out)) * still;
    if (landing === FLOORS) father.at.y += GALLERY_SPOT.up * still;
  }
  pull(look.tower.gait, climbing && tower.climb >= 0 ? 1 : 0, feel(0.6, 1), seconds);
  pull(look.tower.rail, Math.cos(onTower.yaw) >= -0.01 ? 1 : 0, feel(0.4, 1), seconds);
  const right = clamp(look.tower.rail.x, 0, 1);

  // The father.
  let angles: pose.Angles;
  let yaw = facing;
  if (inside && tower.climb >= FLOORS && world.lighthouse.lit) {
    // The lamp alight, he waves down to them from the gallery.
    angles = pose.waving(time);
    yaw = -Math.PI / 2;
  } else if (inside) {
    // In at the door on the flat; on the stair, facing up it, or the lock.
    angles = climbing && tower.climb < 0 ? pose.walking((tower.climb + 1) * 7) : pose.withLantern(right);
    yaw = climbing ? onTower.yaw : onTower.x > PLACES.lighthouse ? Math.PI + 0.5 : -0.5;
  } else if (phase === 'lamp') {
    if (dad.moving) {
      angles = pose.walking(father.stride * 3.4, true);
      yaw = facingYaw(dad.dir);
    } else {
      angles = pose.STAND;
      yaw = 0;
    }
  } else if (phase === 'ashore') {
    angles = dad.moving ? pose.walking(father.stride * 3.4) : pose.onSand(0.74);
    yaw = Math.PI;
  } else if (skiing) {
    angles = boat.hop === 'air' ? pose.jumped : pose.skiing(time, clamp(Math.abs(boat.vx) / 3, 0, 1));
    yaw = facing;
  } else if (phase === 'morning' && since > DANCE_ON) {
    // They wait for the asado, if it is still indoors.
    angles = dad.moving ? pose.walking(father.stride * 3.4) : look.mum.asadoIn ? pose.seated(0.45) : pose.eating(time, 0.45);
    yaw = dad.moving ? facingYaw(dad.dir) : Math.PI;
  } else if (fatherLand) {
    angles = dad.moving ? pose.walking(father.stride * 3.4) : phase === 'dawn' || phase === 'morning' ? pose.embracing : pose.STAND;
    yaw = dad.moving ? facingYaw(dad.dir) : Math.PI;
  } else if (biting) {
    angles = pose.fending;
    yaw = -Math.PI / 2;
  } else if (bitten) {
    angles = pose.hurt;
  } else if (hopStage === 'crouch' || hopStage === 'settle') angles = pose.braced;
  else if (hopStage === 'air') angles = pose.jumped;
  else if (storm && boat.lowered) angles = pose.holdingOn;
  else if (fending) {
    angles = pose.fending;
    yaw = -Math.PI / 2;
  } else if (sharing) {
    const t = mate.time;
    angles = t < MATE.pour ? pose.pouring : t < MATE.offer ? pose.sipping : t < MATE.back + 0.7 ? pose.offering : pose.atMast;
  } else angles = scene.invited ? pose.waving(time + 1) : pose.atMast;
  pose.move(father.figure, angles, seconds);
  pose.turn(father.figure, scene.invited && !scene.playing ? Math.PI : yaw, seconds);
  const mood: pose.Mood = bitten
    ? 'straining'
    : coming
      ? 'scared'
      : hunted || storm || phase === 'ashore'
        ? 'worried'
        : hopStage !== 'none' || skiing || climbing
          ? 'straining'
          : phase === 'dawn' || phase === 'morning' || scene.invited || (inside && world.lighthouse.lit)
            ? 'happy'
            : 'calm';
  // His eyes are on the lock before him or the shark that is coming, or wander over the sea.
  const prey = boats.find((shark) => shark.mode === 'stalk' || shark.mode === 'lunge' || shark.mode === 'bite' || shark.mode === 'dive');
  const gaze =
    inside && !climbing && tower.lock
      ? gazeAt(father, PLACES.lighthouse - father.at.x, 0.1)
      : prey
        ? gazeAt(father, prey.x - father.at.x, -0.7)
        : { x: 0.45 * Math.sin(time * 0.37), y: 0.2 * Math.sin(time * 0.23) };
  pose.express(father.figure, mood, gaze, seconds);
  // On the stair his feet go from step to step, and no spring would keep up with them.
  const weight = clamp(look.tower.gait.x, 0, 1);
  if (weight > 0.001) {
    const flight = clamp(Math.floor(tower.climb), 0, FLOORS - 1);
    const step = pose.onStair({ ...STAIR, run: flightRun(flight) }, clamp(tower.climb, 0, FLOORS) * STEPS, right);
    for (const joint of pose.JOINTS) {
      const value = father.figure.joints[joint];
      // As the gait lets go, the joint keeps what speed it has and moves on to its next pose.
      Object.assign(value, { x: lerp(value.x, step[joint] ?? 0, weight), v: value.v * (1 - weight) });
    }
  }

  // The girls.
  const girl = (who: Person, walk: { moving: boolean; dir: number }, land: { x: number; y: number } | null, lag: number, tending: boolean) => {
    let form: pose.Angles;
    // Aboard, they sit turned a little towards us.
    let turned = facing - 0.5 * Math.cos(facing);
    if (phase === 'lamp' || inside) {
      if (walk.moving) {
        form = pose.walking(who.stride * 4.4, true);
        turned = facingYaw(walk.dir);
      } else {
        form = pose.cranking(lighthouse.crank + lag * 3);
        turned = lag > 0 ? Math.PI : 0;
      }
    } else if (phase === 'ashore') {
      form = walk.moving ? pose.walking(who.stride * 4.4) : pose.onSand(0.42);
      turned = Math.PI;
    } else if (phase === 'morning' && since > DANCE_ON) {
      form = walk.moving ? pose.walking(who.stride * 4.4) : look.mum.asadoIn ? pose.seated(0.3) : pose.eating(time + lag * 2, 0.3);
      turned = walk.moving ? facingYaw(walk.dir) : who.at.x < PLACES.fire ? 0 : Math.PI;
    } else if (land) {
      form = walk.moving ? pose.walking(who.stride * 4.4, true) : phase === 'dawn' || phase === 'morning' ? pose.cheering(time + lag) : pose.STAND;
      turned = walk.moving ? facingYaw(walk.dir) : Math.PI;
    } else if (tending) {
      form = pose.tying(time, 0.22);
      turned = who.at.x <= father.at.x ? 0 : Math.PI;
    } else if (lag === 1 && sharing && mate.time > MATE.offer) {
      form = mate.time < MATE.take + 0.4 || mate.time > MATE.back ? pose.receiving(0.14) : pose.supping(0.14);
      // Round to face her father.
      turned = facing + Math.PI;
    } else if (hopStage === 'air') form = pose.leaping(0.14);
    else if (storm && weather.kind === 'hurricane') form = pose.huddled(0.14);
    else if (coming) form = pose.cowering(0.14);
    else if (hunted || storm || skiing) form = pose.gripping(0.14);
    else if (scene.invited) {
      form = { ...pose.seated(0.14), armR: 2.6, elbowR: 0.4 + Math.sin(time * 9 + lag * 4) * 0.5 };
      turned = Math.PI;
    } else form = pose.seated(0.14);
    pose.move(who.figure, form, seconds);
    pose.turn(who.figure, turned, seconds);

    // Their faces: frightened of what is on them, anxious for their father, delighted by a leap, a ride or home.
    const hurt = bitten || tending;
    const feeling: pose.Mood = coming
      ? 'scared'
      : hurt || hunted || storm || phase === 'ashore'
        ? 'worried'
        : skiing || hopStage === 'air' || phase === 'dawn' || phase === 'morning' || scene.invited || (lag === 1 && sharing)
          ? 'happy'
          : (phase === 'lamp' || inside) && !walk.moving
            ? 'straining'
            : 'calm';
    const eyes = prey
      ? gazeAt(who, prey.x - who.at.x, -0.6)
      : hurt || (lag === 1 && sharing)
        ? gazeAt(who, father.at.x - who.at.x, 0.3)
        : { x: 0.45 * Math.sin(time * 0.43 + lag * 2), y: 0.2 * Math.sin(time * 0.29 + lag) };
    pose.express(who.figure, feeling, eyes, seconds);
  };
  girl(twinA, green, twinALand, 0, false);
  girl(twinB, amber, twinBLand, 1, tended);
  for (const who of [father, twinA, twinB]) pose.trail(who.figure, who.at.x, who.at.y, seconds);

  // Standing, the lantern hangs from the hand nearer us; climbing, that one takes the rail and the other holds it.
  const hand = (side: 1 | -1) =>
    pose.armPoint('father', { x: father.at.x, y: father.at.y, z: father.at.z, yaw: father.figure.yaw.x, roll: father.at.roll, joints: (joint) => father.figure.joints[joint].x }, side);
  const [rightHand, leftHand] = [hand(1), hand(-1)];
  const held = lerp(right, 1 - right, weight);
  Object.assign(look.tower.lantern, { x: lerp(leftHand.x, rightHand.x, held), y: lerp(leftHand.y, rightHand.y, held) - 0.12, z: lerp(leftHand.z, rightHand.z, held) });
  pull(look.tower.lantern.shown, inside && look.tower.cut.x > 0.5 && tower.climb > -0.7 ? 1 : 0, feel(0.4, 1), seconds);

  // Blood only from a bite: a blow bruises.
  pull(wound.shirt, world.wound.bled ? 1 : 0, feel(0.5, 1), seconds);
  pull(wound.cloth, world.wound.bled && time - world.wound.since > 1.9 ? 1 : 0, feel(0.5, 0.9), seconds);
  pull(look.wrap, phase === 'ashore' && look.mum.errand === 'comfort' && !look.mum.walking ? 1 : 0, feel(0.8, 1), seconds);
}

/**
 * The taquirari as they get home: once everyone has been put where they would otherwise be, each dancer is drawn into
 * their part of it, by as much as they are into it.
 */
function stepDance(look: Look, world: World, seconds: number): void {
  const { phase, since } = world;
  const passed = phase === 'dawn' ? since : phase === 'morning' ? DAWN_SECONDS + since : -1;
  // The tune begins a moment after it is called for, and the dancing keeps to it.
  if (musicOf(world) !== 'home') {
    if (passed < 0) look.dance.since = Number.NaN;
  } else if (Number.isNaN(look.dance.since)) look.dance.since = world.time + 0.1;
  const beat = Number.isNaN(look.dance.since) ? 0 : (world.time - look.dance.since) / BEAT;

  for (const dancer of DANCERS) {
    const mine = look.dance[dancer];
    const figure = dancer === 'mother' ? look.mother : look[dancer].figure;
    const walker = dancer === 'mother' ? look.mum : look[dancer];
    // Indoors she cannot be moved: she comes out first.
    const step = dancer === 'mother' && look.mum.indoor > 0.001 ? null : dance(dancer, passed, beat);
    pull(mine.weight, step ? 1 : 0, feel(0.5, 1), seconds);
    pull(figure.flare, step?.flare ?? 0, feel(0.4, 0.9), seconds);
    const weight = clamp(mine.weight.x, 0, 1);
    let way = 0;
    if (step) {
      way = Math.sign(step.x - mine.x);
      // Far from their place they turn to it before setting off; close by, a step to any side will do.
      const ready = Math.abs(step.x - mine.x) < 0.3 || Math.cos(figure.yaw.x) * way > 0.3;
      const x = ready ? towards(mine.x, step.x, DANCE_PACE * seconds) : mine.x;
      mine.stride += Math.abs(x - mine.x);
      // Still on their way there, they run; arrived, they dance.
      // Slowly enough that the arms have time to go from running to dancing.
      const gap = Math.abs(step.x - x);
      Object.assign(mine, { x, z: step.z, hop: step.hop, gap, away: towards(mine.away, smooth(0.15, 0.7, gap), 2.5 * seconds) });
    } else mine.x = walker.x;
    if (weight < 0.001) continue;
    walker.x = mine.x;
    if (dancer !== 'mother') {
      const { at } = look[dancer];
      Object.assign(at, { x: mine.x, y: at.y + mine.hop * weight, z: lerp(at.z, mine.z, weight) });
    }
    if (!step) continue;
    const aim = mine.away > 0.3 ? facingYaw(way) : step.yaw;
    const turned = figure.yaw.x + wrapAngle(aim - figure.yaw.x) * weight;
    Object.assign(figure.yaw, { x: towards(figure.yaw.x, turned, DANCE_TURN * seconds), v: figure.yaw.v * (1 - weight) });
    const running = pose.walking(mine.stride * 3.6, true);
    for (const joint of pose.JOINTS) mine.angles[joint] = lerp(step.angles[joint] ?? 0, running[joint] ?? 0, mine.away);
  }
  const her = look.dance.mother.weight.x > 0.5;
  pull(look.props.kerchief, her ? 1 : 0, feel(0.35, 1), seconds);
  pull(look.props.blooms, her ? 1 : 0, feel(0.35, 1), seconds);
}

/** How far the turtle has got, home with them: to the edge from the dawn, fed there, and then up by the fire. */
function landingOf({ mum }: Look, { phase }: World): Landing {
  if (phase !== 'dawn' && phase !== 'morning') return 'sea';
  if (mum.fed) return 'fire';
  return mum.errand === 'turtle' && mum.errandTime > 0 ? 'fed' : 'edge';
}

/** One step of everything that is drawn, after the rules have taken theirs. */
export function stepLook(look: Look, world: World, scene: Scene, seconds: number, random: () => number): void {
  // Between two nights, while nothing can be seen, everything goes back to the start.
  if (veilOf(world) > 0.97) resetBehindVeil(look, world);
  const goal = cameraGoal(world, scene.view, scene.playing);
  if (!look.ready) {
    // The first frame starts where it means to be.
    Object.assign(look.camera.x, { x: goal.x });
    Object.assign(look.camera.ppm, { x: goal.ppm });
    Object.assign(look.camera.line, { x: goal.line });
    Object.assign(look.camera.eye, { x: goal.eye });
    Object.assign(look.camera.lift, { x: goal.focus * goal.ppm, v: 0 });
    Object.assign(look.camera, { toward: goal.x, zoomTo: goal.ppm, liftTo: goal.focus * goal.ppm, lineTo: goal.line });
    look.boat.buoy.x = waveHeight(world.boat.x, 0, world.time, look.weather.sea);
    look.boat.y = look.boat.buoy.x;
    // What was won earlier is already there.
    look.gifts.forEach((gift, index) => (gift.x = isWon(GIFTS[index]!, world.memory.trips) ? 1 : 0));
    look.ready = true;
  }
  look.gifts.forEach((gift, index) => pull(gift, isWon(GIFTS[index]!, world.memory.trips) ? 1 : 0, feel(1.6, 1), seconds));
  const follow = scene.playing && (playable(world.phase) || world.phase === 'washing');
  // Crossing the whole sea, it travels and never whips round; nor does it snap in on the tower.
  look.camera.toward = towards(look.camera.toward, goal.x, PAN * seconds);
  look.camera.zoomTo = towards(look.camera.zoomTo, goal.ppm, ZOOM * seconds);
  look.camera.liftTo = towards(look.camera.liftTo, goal.focus * look.camera.ppm.x, Math.min(CRANE, SINK * look.camera.ppm.x) * seconds);
  look.camera.lineTo = towards(look.camera.lineTo, goal.line, SLIDE * seconds);
  pull(look.camera.x, look.camera.toward, feel(follow ? 0.8 : 1.5, 1), seconds);
  pull(look.camera.ppm, look.camera.zoomTo, feel(1.6, 1), seconds);
  pull(look.camera.line, look.camera.lineTo, feel(1.6, 1), seconds);
  pull(look.camera.eye, goal.eye, feel(1.6, 1), seconds);
  pull(look.camera.lift, look.camera.liftTo, feel(0.7, 1), seconds);

  stepWeatherLook(look.weather, world, scene.playing, seconds);
  stepBoatLook(look, world, scene.playing, seconds);

  const { lighthouse } = look;
  // The girls turn the works while he is inside: hard while he climbs.
  if (world.phase === 'lamp' && world.tower.climb > -1) lighthouse.crank += (world.tower.climb < world.tower.open ? 5 : 1) * seconds;
  pull(lighthouse.lit, world.lighthouse.lit ? 1 : 0, feel(1.4, 1), seconds);
  const beam = scene.playing && (world.phase === 'back' || world.phase === 'boarding') ? world.lighthouse.beam : null;
  // Slow enough that the first frame of a new sweep is still all but unseen.
  pull(lighthouse.glow, beam === null ? 0 : 1, feel(0.46, 1), seconds);
  // It sets off again from the lighthouse only once the last sweep has faded out.
  if (beam !== null && (lighthouse.glow.x < 0.05 || Math.abs(beam - lighthouse.beam) < BEAM.speed * 0.1)) lighthouse.beam = beam;

  stepMum(look, world, scene, seconds, random);
  stepFamily(look, world, scene, seconds);
  stepDance(look, world, seconds);
  stepCreatureLook(look.creatures, world, scene.playing, { y: look.boat.y, tilt: look.boat.tilt.x, yaw: look.boat.yaw.x, roll: look.boat.roll.x }, look.weather.sea, seconds, landingOf(look, world));
  stepTowerLook(look, world, scene, seconds);
  // After the family: the jaws and the mate go to where their hands are.
  stepMate(look, world, seconds);
  world.sharks.forEach((_, index) => stepSharkLook(look, world, scene, index, seconds));
  stepStarLook(look, world, scene, seconds);
  pull(look.dawn, world.phase === 'dawn' || world.phase === 'morning' ? 1 : 0, feel(6, 1), seconds);
}

/** Between two nights, while nothing can be seen, everyone and everything goes back to the start. */
function resetBehindVeil(look: Look, world: World): void {
  const put = (value: Spring, x: number) => Object.assign(value, { x, v: 0 });
  for (const who of ['father', 'twinA', 'twinB'] as const) {
    put(look[who].ashore, 0);
    put(look[who].seat.x, SEATS[who].x);
    put(look[who].seat.y, SEATS[who].y);
    put(look[who].seat.z, SEATS[who].z);
  }
  put(look.boat.yaw, 0);
  put(look.boat.tilt, 0);
  put(look.boat.buoy, waveHeight(world.boat.x, 0, world.time));
  put(look.boat.cold, 0);
  put(look.boat.ring, 1);
  put(look.boat.roll, 0);
  for (const shark of look.sharks) put(shark.alpha, 0);
  Object.assign(look.mate, { time: -1, served: false });
  put(look.mate.shown, 0);
  put(look.star.glow, 0);
  put(look.star.held, 0);
  put(look.wound.shirt, 0);
  put(look.wound.cloth, 0);
  put(look.wrap, 0);
  put(look.lighthouse.lit, 0);
  put(look.lighthouse.glow, 0);
  const { tower } = look;
  for (const value of [tower.cut, tower.shown, tower.soft, tower.gait, tower.flame, tower.beam, tower.lantern.shown]) put(value, 0);
  put(tower.rail, 1);
  put(look.dawn, 0);
  Object.assign(look, { weather: newWeatherLook(), creatures: newCreatureLook() });
  for (const value of Object.values(look.gear)) put(value, 0);
  put(look.wade, 0);
  put(look.aside, 0);
  // Whatever the last night left her holding in, a new one starts with it out, and nobody has eaten.
  Object.assign(look.mum, { asadoIn: false, chopped: false, fed: false, baked: false, served: 0, dined: false, washingIn: false, turtleBeached: false, indoor: 0 });
  Object.assign(look.dinner, { father: 0, twinA: 0, twinB: 0, mother: 0 });
  look.dance.since = Number.NaN;
  for (const dancer of DANCERS) put(look.dance[dancer].weight, 0);
  put(look.window.shown, 0);
  look.window.about = null;
  const { home } = look;
  Object.assign(home, { turned: 0, turning: 0, stoked: 0, heap: 0 });
  put(home.turn, 0);
  put(home.roast, RAW);
  put(home.asado, 1);
  for (const value of [home.attic, home.hatch, home.snow, home.board, home.pot, home.clay, home.flyer.alpha]) put(value, 0);
  home.tray = 0;
  for (const value of Object.values(look.meal)) put(value, 0);
  look.ready = false;
}

/** Runs the look on a still world, so that the first picture shows everyone already in their places. */
export function settle(look: Look, world: World, scene: Scene, seconds: number, random: () => number): void {
  for (let i = 0; i < 240; i += 1) stepLook(look, world, scene, seconds, random);
}
