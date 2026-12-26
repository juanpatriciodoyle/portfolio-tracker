/**
 * The picture at one moment, as plain numbers: the only thing the drawing reads. Frames are drawn between the last two
 * steps by mixing two of these, and a test walks them through whole nights to see that nothing in them ever jumps.
 */
import { depthOf, type View } from './camera';
import { motherAt, PIECES, PROPS, type Look, type Person, type Prop } from './look';
import { clamp } from './math';
import { JOINTS, type Figure, type Joint } from './rig';
import { NIGHTS_BUILT } from './nights';
import { veilOf } from './step';
import { captureWeather, newSeaPose, newWeatherPose, type SeaPose, type WeatherPose } from './weatherLook';
import { BLOOD_SECONDS, type World } from './world';

export type FigurePose = Record<Joint, number> & { x: number; y: number; z: number; yaw: number; roll: number; hair: number; skirt: number };

export interface SharkPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  jaw: number;
  swim: number;
  alpha: number;
  /** How much of it shows through the water, and the glint of its eyes. */
  seen: number;
  eyes: number;
}

export interface Pose {
  time: number;
  camera: { x: number; ppm: number; line: number; eye: number };
  boat: { x: number; y: number; tilt: number; roll: number; yaw: number; sail: number; billow: number; swing: number; glow: number; beam: number; aim: number; ring: number; cold: number };
  sharks: SharkPose[];
  father: FigurePose;
  twinA: FigurePose;
  twinB: FigurePose;
  mother: FigurePose;
  wound: { shirt: number; cloth: number };
  props: Record<Prop, number>;
  cycle: number;
  wrap: number;
  home: {
    z: number;
    shirts: number[];
    porch: number[];
    fire: number;
    chimney: number;
    door: number;
    oven: number;
    saltenas: number;
    turn: number;
    won: number;
    /** The asado on its cross (1) or taken in (0), the attic lamp, the shutters, the snow, the board round the fire and the pot on it. */
    asado: number;
    attic: number;
    shutters: number;
    snow: number;
    board: number;
    pot: number;
    /** A shirt the wind takes. */
    flyer: { x: number; y: number; turn: number; alpha: number };
  };
  /** The family's gear: fins, mask and tank; the torch in his hand and the rope he is held by; the skis; their hats. */
  gear: { diving: number; torch: number; tether: number; skis: number; hats: number };
  /** The round window on her, and where it looks. */
  window: { shown: number; x: number; y: number };
  sea: SeaPose;
  weather: WeatherPose;
  /** The mate gourd, where it is held, and the flask poured from. */
  mate: { x: number; y: number; z: number; shown: number; potX: number; potY: number; potZ: number; flask: number };
  /** A shooting star: where it is once down, its streak across the sky and its light once caught. */
  star: { x: number; y: number; glow: number; sky: number; streak: number; held: number };
  island: { z: number; lit: number; crank: number; beam: number; glow: number };
  /** Inside the lighthouse: its opening, the lock's panel and pieces, the lamp, the flame and his lantern. */
  tower: {
    cut: number;
    shown: number;
    kind: number;
    floor: number;
    from: number;
    to: number;
    pieces: number[];
    glow: number[];
    lamp: number;
    flame: number;
    beam: number;
    lantern: { x: number; y: number; z: number; shown: number };
  };
  blood: { x: number; y: number; age: number; alpha: number }[];
  dawn: number;
  moon: { lit: number; side: number };
  veil: number;
}

const figurePose = (): FigurePose => ({ ...(Object.fromEntries(JOINTS.map((joint) => [joint, 0])) as Record<Joint, number>), x: 0, y: 0, z: 0, yaw: 0, roll: 0, hair: 0, skirt: 0 });

export const newPose = (): Pose => ({
  time: 0,
  camera: { x: 0, ppm: 40, line: 0, eye: 2.3 },
  boat: { x: 0, y: 0, tilt: 0, roll: 0, yaw: 0, sail: 1, billow: 0, swing: 0, glow: 1, beam: 0, aim: 0, ring: 1, cold: 0 },
  sharks: [0, 1].map(() => ({ x: 0, y: -4, z: 0, yaw: 0, pitch: 0, roll: 0, jaw: 0, swim: 0, alpha: 0, seen: 0, eyes: 0 })),
  father: figurePose(),
  twinA: figurePose(),
  twinB: figurePose(),
  mother: figurePose(),
  wound: { shirt: 0, cloth: 0 },
  props: Object.fromEntries(PROPS.map((prop) => [prop, 0])) as Record<Prop, number>,
  cycle: 0,
  wrap: 0,
  home: { z: 0, shirts: [0, 0, 0], porch: [0, 0, 0], fire: 0, chimney: 0, door: 0, oven: 0, saltenas: 0, turn: 0, won: 0, asado: 1, attic: 0, shutters: 0, snow: 0, board: 0, pot: 0, flyer: { x: 0, y: 0, turn: 0, alpha: 0 } },
  gear: { diving: 0, torch: 0, tether: 0, skis: 0, hats: 0 },
  window: { shown: 0, x: 0, y: 0 },
  sea: newSeaPose(),
  weather: newWeatherPose(),
  mate: { x: 0, y: 0, z: 0, shown: 0, potX: 0, potY: 0, potZ: 0, flask: 0 },
  star: { x: 0, y: 0, glow: 0, sky: 0, streak: 0, held: 0 },
  island: { z: 0, lit: 0, crank: 0, beam: 0, glow: 0 },
  tower: { cut: 0, shown: 0, kind: 0, floor: 0, from: 0, to: 0, pieces: Array.from({ length: PIECES }, () => 0), glow: Array.from({ length: PIECES }, () => 0), lamp: 0, flame: 0, beam: 0, lantern: { x: 0, y: 0, z: 0, shown: 0 } },
  blood: Array.from({ length: 6 }, () => ({ x: 0, y: 0, age: 0, alpha: 0 })),
  dawn: 0,
  moon: { lit: 1, side: 1 },
  veil: 0,
});

function writeFigure(out: FigurePose, figure: Figure, x: number, y: number, z: number, roll: number): void {
  for (const joint of JOINTS) out[joint] = figure.joints[joint].x;
  out.x = x;
  out.y = y;
  out.z = z;
  out.roll = roll;
  out.yaw = figure.yaw.x;
  out.hair = figure.hair.x;
  out.skirt = figure.skirt.x;
}

const writePerson = (out: FigurePose, who: Person) => writeFigure(out, who.figure, who.at.x, who.at.y, who.at.z, who.at.roll);

export function capture(world: World, look: Look, view: View, motherGround: number, out: Pose): Pose {
  const camera = out.camera;
  camera.x = look.camera.x.x;
  camera.ppm = look.camera.ppm.x;
  // Risen, the picture slides down and the eye goes up by the same: the horizon stays where it was.
  camera.line = look.camera.line.x + look.camera.lift.x;
  camera.eye = look.camera.eye.x + look.camera.lift.x / camera.ppm;
  out.time = world.time;
  const boat = out.boat;
  boat.x = world.boat.x;
  boat.y = look.boat.y;
  boat.tilt = look.boat.tilt.x;
  boat.roll = look.boat.roll.x;
  boat.yaw = look.boat.yaw.x;
  boat.sail = look.boat.sail.x;
  boat.billow = look.boat.billow.x;
  boat.swing = look.boat.swing.x;
  boat.glow = clamp(look.boat.glow.x, 0, 1.2);
  boat.beam = clamp(look.boat.beam.x, 0, 1);
  boat.aim = world.lantern.aim;
  boat.ring = clamp(look.boat.ring.x, 0, 1);
  boat.cold = clamp(look.boat.cold.x, 0, 1);
  look.sharks.forEach((shark, index) => {
    const into = out.sharks[index]!;
    into.x = shark.x;
    into.y = shark.y;
    into.z = shark.z.x;
    into.yaw = shark.yaw.x;
    into.pitch = shark.pitch.x;
    into.roll = shark.roll.x;
    into.jaw = clamp(shark.jaw.x, -0.05, 1.1);
    into.swim = shark.swim;
    into.alpha = clamp(shark.alpha.x, 0, 1);
    into.seen = clamp(shark.seen.x, 0, 1);
    into.eyes = clamp(shark.eyes.x, 0, 1);
  });
  writePerson(out.father, look.father);
  writePerson(out.twinA, look.twinA);
  writePerson(out.twinB, look.twinB);
  const mum = motherAt(look, motherGround);
  writeFigure(out.mother, look.mother, mum.x, mum.y, mum.z, 0);
  out.wound.shirt = clamp(look.wound.shirt.x, 0, 1);
  out.wound.cloth = clamp(look.wound.cloth.x, 0, 1);
  for (const prop of PROPS) out.props[prop] = clamp(look.props[prop].x, 0, 1);
  out.cycle = look.cycle;
  out.wrap = clamp(look.wrap.x, 0, 1);
  out.home.z = depthOf('home', camera, view);
  look.home.shirts.forEach((shirt, index) => (out.home.shirts[index] = clamp(shirt.x, 0, 1.1)));
  look.home.porch.forEach((lamp, index) => (out.home.porch[index] = clamp(lamp.x, 0, 1)));
  out.home.fire = look.home.fire.x;
  out.home.chimney = look.home.chimney.x;
  out.home.door = clamp(look.home.door.x, 0, 1);
  out.home.oven = clamp(look.home.oven.x, 0, 1);
  out.home.saltenas = look.home.saltenas;
  out.home.turn = look.home.turn.x;
  out.home.won = clamp(look.home.won.x, 0, NIGHTS_BUILT - 1);
  out.home.asado = clamp(look.home.asado.x, 0, 1);
  out.home.attic = clamp(look.home.attic.x, 0, 1);
  out.home.shutters = clamp(look.home.shutters.x, 0, 1);
  out.home.snow = clamp(look.home.snow.x, 0, 1);
  out.home.board = clamp(look.home.board.x, 0, 1);
  out.home.pot = clamp(look.home.pot.x, 0, 1);
  const { flyer } = look.home;
  Object.assign(out.home.flyer, { x: flyer.x, y: flyer.y, turn: flyer.turn, alpha: clamp(flyer.alpha.x, 0, 1) });
  Object.assign(out.gear, {
    diving: clamp(look.gear.diving.x, 0, 1),
    torch: clamp(look.gear.torch.x, 0, 1),
    tether: clamp(look.gear.tether.x, 0, 1),
    skis: clamp(look.gear.skis.x, 0, 1),
    hats: clamp(look.gear.hats.x, 0, 1),
  });
  Object.assign(out.window, { shown: clamp(look.window.shown.x, 0, 1), x: look.window.x, y: look.window.y });
  captureWeather(world, look.weather, out.sea, out.weather);
  const { mate, star } = look;
  Object.assign(out.mate, { x: mate.at.x, y: mate.at.y, z: mate.at.z, shown: clamp(mate.shown.x, 0, 1), potX: mate.pot.x, potY: mate.pot.y, potZ: mate.pot.z, flask: clamp(mate.flask.x, 0, 1) });
  Object.assign(out.star, { x: star.x, y: star.y, glow: clamp(star.glow.x, 0, 1), sky: clamp(star.sky.x, 0, 1), streak: star.streak, held: clamp(star.held.x, 0, 1) });
  out.island.z = depthOf('island', camera, view);
  out.island.lit = clamp(look.lighthouse.lit.x, 0, 1);
  out.island.crank = look.lighthouse.crank;
  out.island.beam = look.lighthouse.beam;
  out.island.glow = clamp(look.lighthouse.glow.x, 0, 1);
  const tower = out.tower;
  const inner = look.tower;
  tower.cut = clamp(inner.cut.x, 0, 1);
  tower.shown = clamp(inner.shown.x, 0, 1);
  tower.kind = inner.kind;
  tower.floor = inner.floor;
  tower.from = inner.lock?.kind === 'mirrors' ? inner.lock.from : 0;
  tower.to = inner.lock?.kind === 'mirrors' ? inner.lock.to : 0;
  inner.pieces.forEach((piece, index) => (tower.pieces[index] = piece.x));
  inner.glow.forEach((glow, index) => (tower.glow[index] = clamp(glow.x, 0, 1)));
  tower.lamp = clamp(inner.lamp.x, 0, 1);
  tower.flame = clamp(inner.flame.x, 0, 1);
  tower.beam = clamp(inner.beam.x, 0, 3);
  Object.assign(tower.lantern, { x: inner.lantern.x, y: inner.lantern.y, z: inner.lantern.z, shown: clamp(inner.lantern.shown.x, 0, 1) });
  world.blood.forEach((cloud, index) => {
    const into = out.blood[index]!;
    into.x = cloud.x;
    into.y = cloud.y;
    into.age = Math.max(0, cloud.age);
    into.alpha = cloud.age < 0 ? 0 : Math.min(1, cloud.age * 2.5) * clamp(1 - cloud.age / BLOOD_SECONDS, 0, 1);
  });
  out.dawn = clamp(look.dawn.x, 0, 1);
  out.moon.lit = look.moon.lit;
  out.moon.side = look.moon.side;
  out.veil = veilOf(world);
  return out;
}

/** Values that go round, with how far round: mixed the short way. */
export const ROUND: Record<string, number> = { aim: Math.PI * 2, cycle: 1 };

/** The short way from `from` to `to` on a circle `turn` round. */
export const around = (from: number, to: number, turn: number): number => {
  const way = (to - from) % turn;
  return way > turn / 2 ? way - turn : way < -turn / 2 ? way + turn : way;
};

type Node = Record<string, unknown>;

/** `part` of the way from `from` to `to`, written into `out`. */
export function mix(from: Pose, to: Pose, part: number, out: Pose): Pose {
  blend(from as unknown as Node, to as unknown as Node, part, out as unknown as Node);
  return out;
}

function blend(from: Node, to: Node, part: number, out: Node): void {
  for (const key in to) {
    const value = to[key];
    if (typeof value === 'number') {
      const start = from[key] as number;
      const turn = ROUND[key];
      out[key] = turn === undefined ? start + (value - start) * part : start + around(start, value, turn) * part;
    } else blend(from[key] as Node, value as Node, part, out[key] as Node);
  }
}
