/**
 * Nothing on screen is ever set directly: it is moved by physics or follows a spring. Whole nights are played here and
 * every drawn number is watched from one frame to the next.
 */
import { describe, expect, it } from 'vitest';
import { distanceOf, type View } from '../camera';
import { newLook, settle, stepLook } from '../look';
import { around, capture, mix, newPose, ROUND, type Pose } from '../pose';
import { startNight, stepWorld } from '../step';
import type { WeatherKind } from '../weather';
import { groundAt, newWorld, NO_INPUT, PLACES, STEP, type Input } from '../world';
import { AVERAGE, ON_CI, PERFECT, playNight, RUSHER, seeded, type Skill } from './players';

const VIEW: View = { width: 1440, height: 900, bottom: 650 };

/** The most each may change between two frames, 60 to a second. */
function limit(path: string, key: string): number {
  if (path === 'camera.x') return 0.5;
  if (path === 'camera.ppm') return 1.6;
  // The lighthouse's sweep crosses the sea in under two seconds.
  if (path === 'island.beam') return 0.8;
  // Coming down from the top of the lighthouse the picture cranes: about as fast as it pans across the sea.
  if (path === 'camera.line') return 16;
  if (path === 'camera.eye') return 0.15;
  if (key === 'time') return 0.02;
  if (key === 'swim') return 0.4;
  // A swung axe is quick; nothing else turns as fast.
  if (['armL', 'armR', 'elbowL', 'elbowR'].includes(key)) return 0.4;
  // She takes the iron cross and turns it in a second.
  if (['yaw', 'pitch', 'roll', 'tilt', 'aim', 'lean', 'nod', 'legL', 'legR', 'kneeL', 'kneeR', 'hair', 'skirt', 'swing', 'crank', 'turn'].includes(key)) return 0.35;
  if (['x', 'y', 'z', 'height', 'drop'].includes(key)) return 0.4;
  if (key === 'age') return 0.05;
  // Opacities, sizes and glows.
  return 0.3;
}

type Node = Record<string, unknown>;

function leaves(node: Node, path: string, into: Map<string, number>): Map<string, number> {
  for (const [key, value] of Object.entries(node)) {
    const name = path ? `${path}.${key}` : key;
    if (typeof value === 'number') into.set(name, value);
    else leaves(value as Node, name, into);
  }
  return into;
}

/** What cannot be seen may be anywhere. */
function unseen(name: string, before: Map<string, number>, after: Map<string, number>): boolean {
  const faded = (of: string) => before.get(of)! < 0.05 && after.get(of)! < 0.05;
  const [first, second] = name.split('.');
  if (first === 'sharks' || first === 'blood') return !name.endsWith('alpha') && faded(`${first}.${second}.alpha`);
  if (name === 'sea.bore.x') return faded('sea.bore.height');
  if (/^sea\.ridges\.\d\.(x|face|foam)$/.test(name)) return faded(name.replace(/\w+$/, 'height'));
  // The weather's dangers, and what else fades in and out: nothing of one is seen while its alpha is gone.
  const danger = /^weather\.(squid\.arms\.\d|reefs\.\d|logs\.\d|jellies\.\d|cracks\.\d|wreck|orca|spout|squid|paper)\.(?!alpha)/.exec(name);
  if (danger) return faded(`weather.${danger[1]}.alpha`);
  // Lightning is new each time: it lights up where it strikes.
  if (name === 'weather.bolt') return before.get('weather.flash')! < 0.05;
  if (name.startsWith('home.flyer.') && !name.endsWith('alpha')) return faded('home.flyer.alpha');
  if (name === 'window.x' || name === 'window.y') return faded('window.shown');
  if (name === 'island.beam') return faded('island.glow');
  if (name === 'star.x' || name === 'star.y') return faded('star.glow');
  if (name === 'star.streak') return faded('star.sky');
  if (name === 'mate.x' || name === 'mate.y' || name === 'mate.z') return faded('mate.shown');
  if (name.startsWith('mate.pot')) return faded('mate.flask');
  if (name === 'cycle') return faded('props.axe') && faded('props.shirt');
  if (/^tower\.(kind|floor|pieces|working|turns|layout|focus|glow)/.test(name)) return faded('tower.shown');
  // The friends, sights, crab and key cue: nothing of one is seen while its alpha is gone.
  const thing = /^(friends\.\w+|sights\.\w+|crab|cue)\.(?!alpha)/.exec(name);
  if (thing) return faded(`${thing[1]}.alpha`);
  if (name === 'tower.lantern.x' || name === 'tower.lantern.y' || name === 'tower.lantern.z') return faded('tower.lantern.shown');
  return false;
}

/** Depth is judged as the size it makes things, since far off a great distance moves them very little. */
const sizeAt = (z: number, pose: Pose) => distanceOf(pose.camera, VIEW) / (distanceOf(pose.camera, VIEW) - z);

function check(before: Pose, after: Pose): void {
  if (before.veil > 0.95 || after.veil > 0.95) return;
  const was = leaves(before as unknown as Node, '', new Map());
  const is = leaves(after as unknown as Node, '', new Map());
  for (const [name, value] of is) {
    // A number that is not one passes every comparison below, so it is caught here.
    if (!Number.isFinite(value)) expect.fail(`${name} is ${value} at ${after.time.toFixed(2)} s`);
    if (unseen(name, was, is)) continue;
    const key = name.split('.').pop()!;
    let change: number;
    let most = limit(name, key);
    if (name === 'home.z' || name === 'island.z') {
      change = Math.abs(sizeAt(value, after) - sizeAt(was.get(name)!, before));
      most = 0.035;
    } else {
      const turn = ROUND[key];
      change = Math.abs(turn === undefined ? value - was.get(name)! : around(was.get(name)!, value, turn));
    }
    if (change > most) expect.fail(`${name} jumped ${change.toFixed(3)} (from ${was.get(name)!.toFixed(3)} to ${value.toFixed(3)}) at ${after.time.toFixed(2)} s`);
  }
}

/** The game's own loop: rules and looks at 120 a second, a picture at 60. */
function film() {
  const look = newLook();
  const random = seeded(9);
  let previous = newPose();
  let next = newPose();
  let steps = 0;
  let frames = 0;
  let settled = false;
  return {
    look,
    frames: () => frames,
    step(world: ReturnType<typeof newWorld>, playing: boolean, invited = false) {
      if (!settled) settle(look, world, { view: VIEW, playing, invited }, STEP, random);
      settled = true;
      stepLook(look, world, { view: VIEW, playing, invited }, STEP, random);
      steps += 1;
      if (steps % 2) return;
      [previous, next] = [next, previous];
      capture(world, look, VIEW, groundAt(look.mum.x), next);
      if (frames > 0) check(previous, next);
      frames += 1;
    },
  };
}

describe('nothing jumps', () => {
  it.skipIf(ON_CI).each<[string, Skill, number, (readonly WeatherKind[])?]>([
    ['a night won', PERFECT, 3],
    ['a night lost by rushing', RUSHER, 2],
    ['an average night', AVERAGE, 11],
    ['big waves and a low tide', PERFECT, 4, ['waves', 'low']],
    ['a low tide and big waves', AVERAGE, 6, ['low', 'waves']],
    ['a high tide and ice', PERFECT, 5, ['high', 'ice']],
    ['ice and a high tide', AVERAGE, 8, ['ice', 'high']],
    ['a hurricane both ways', PERFECT, 7, ['hurricane', 'hurricane']],
    ['a hurricane lost by rushing', RUSHER, 3, ['hurricane', 'hurricane']],
    ['a low tide lost by rushing', RUSHER, 4, ['low', 'low']],
  ])('through %s and what follows it', (_name, skill, seed, weathers) => {
    const camera = film();
    let last: Parameters<NonNullable<Parameters<typeof playNight>[2]>>[0] | null = null;
    playNight(
      skill,
      seed,
      (world) => {
        if (last) camera.step(world, true);
        last = world;
      },
      1,
      weathers,
    );
    const world = last!;
    // The last step of the rules has not been drawn yet.
    camera.step(world, true);
    const random = seeded(seed);
    const input: Input = { ...NO_INPUT };
    // The end of the night plays out, then it is left for the sign-in and taken up again.
    for (let i = 0; i < 120 * 14; i += 1) {
      stepWorld(world, input, random);
      camera.step(world, true);
    }
    for (let i = 0; i < 120 * 4; i += 1) camera.step(world, false, i > 240);
    expect(startNight(world)).toBe(true);
    for (let i = 0; i < 120 * 6; i += 1) {
      stepWorld(world, { ...NO_INPUT, drive: 1 }, random);
      camera.step(world, true);
    }
    expect(camera.frames()).toBeGreaterThan(1500);
  });

  it('from the sign-in screen into a night, out to sea, away and back', () => {
    const camera = film();
    const world = newWorld(1);
    const random = seeded(2);
    for (let i = 0; i < 120 * 40; i += 1) camera.step(world, false, i > 120 * 30);
    startNight(world);
    for (let i = 0; i < 120 * 6; i += 1) {
      stepWorld(world, { ...NO_INPUT, drive: 1, hop: i % 300 === 0, light: i % 400 < 100, press: i % 400 === 0 }, random);
      camera.step(world, true);
    }
    // Left half way: the night waits while the camera goes home.
    for (let i = 0; i < 120 * 5; i += 1) camera.step(world, false);
    for (let i = 0; i < 120 * 3; i += 1) {
      stepWorld(world, { ...NO_INPUT, drive: 1 }, random);
      camera.step(world, true);
    }
    expect(world.boat.x).toBeGreaterThan(PLACES.homeHarbour);
  });

  it('settles the sea while a night is left half way', () => {
    const look = newLook();
    const world = newWorld(1);
    Object.assign(world, { phase: 'out' });
    Object.assign(world.weather, { kind: 'hurricane', leg: 1, stage: 'on', strength: 1 });
    Object.assign(world.sea, { tide: 0.5, swell: 1.9 });
    const random = seeded(3);
    const pose = newPose();
    for (const playing of [true, false]) {
      for (let i = 0; i < 600; i += 1) stepLook(look, world, { view: VIEW, playing, invited: false }, STEP, random);
      capture(world, look, VIEW, 0, pose);
      expect(pose.weather.rain).toBeCloseTo(playing ? 1 : 0, 1);
      expect(pose.sea.tide).toBeCloseTo(playing ? 0.5 : 0, 1);
      expect(pose.sea.swell).toBeCloseTo(playing ? 1.9 : 1, 1);
    }
  });

  it('puts the lights away while a night is left half way', () => {
    const look = newLook();
    const world = newWorld(1);
    Object.assign(world, { phase: 'back' });
    world.lantern.shining = true;
    world.lighthouse.lit = true;
    world.lighthouse.beam = 40;
    const random = seeded(3);
    const pose = newPose();
    for (const playing of [true, false]) {
      for (let i = 0; i < 120; i += 1) stepLook(look, world, { view: VIEW, playing, invited: false }, STEP, random);
      capture(world, look, VIEW, 0, pose);
      expect(pose.boat.beam).toBeCloseTo(playing ? 1 : 0, 1);
      expect(pose.island.glow).toBeCloseTo(playing ? 1 : 0, 1);
    }
  });

  it('mixes two frames the short way round a circle', () => {
    const [from, to, out] = [newPose(), newPose(), newPose()];
    from.boat.aim = 3.1;
    to.boat.aim = -3.1;
    from.cycle = 0.98;
    to.cycle = 0.02;
    mix(from, to, 0.5, out);
    expect(Math.abs(out.boat.aim)).toBeGreaterThan(3.1);
    expect(out.cycle).toBeCloseTo(1, 5);
  });
});
