/**
 * How the weather looks: each danger fades in as it comes and out as it goes, what the light falls on brightens, and
 * nothing is ever moved while it can be seen. Stepped with the rules; the drawing reads only the plain numbers.
 */
import { DIVE } from './diver';
import { clamp, feel, lerp, pull, smooth, spring, towards, wrapAngle, type Spring } from './math';
import { CRACK } from './threats/crack';
import { JELLY } from './threats/jelly';
import { LOG } from './threats/log';
import { REEF } from './threats/reef';
import { SQUID } from './threats/squid';
import { RIDGES, stillSea, type Sea } from './water';
import { iceOf } from './weather';
import type { World } from './world';

interface Shown {
  alpha: Spring;
  lit: Spring;
}

const shown = (): Shown => ({ alpha: spring(), lit: spring() });

export interface WeatherLook {
  /** The weather as far as it shows: none while a night is left half way, and the sea drawn and floated on with it. */
  present: Spring;
  sea: Sea;
  foam: Spring[];
  reefs: Shown[];
  wreck: Shown & { chain: Spring };
  logs: Shown[];
  jellies: Shown[];
  cracks: Shown[];
  orca: Shown & { x: number; y: number; yaw: Spring; pitch: Spring; jaw: Spring; swim: number };
  spout: Shown & { spin: number };
  squid: Shown & { open: Spring; x: number; arms: (Shown & { rise: Spring; bend: Spring; x: number; side: 1 | -1 })[] };
  paper: Spring;
  /** The white of a lightning flash, and where it struck: moved only while unseen. */
  flash: Spring;
  bolt: number;
}

export const newWeatherLook = (): WeatherLook => ({
  present: spring(1),
  sea: stillSea(),
  foam: Array.from({ length: RIDGES }, () => spring()),
  reefs: Array.from({ length: REEF.count }, shown),
  wreck: { ...shown(), chain: spring() },
  logs: Array.from({ length: LOG.count }, shown),
  jellies: Array.from({ length: JELLY.count }, shown),
  cracks: Array.from({ length: CRACK.count }, shown),
  orca: { ...shown(), x: 0, y: -6, yaw: spring(), pitch: spring(), jaw: spring(), swim: 0 },
  spout: { ...shown(), spin: 0 },
  squid: { ...shown(), open: spring(), x: 0, arms: Array.from({ length: SQUID.count }, () => ({ ...shown(), rise: spring(), bend: spring(), x: 0, side: 1 as const })) },
  paper: spring(),
  flash: spring(),
  bolt: 0,
});

const fade = (value: Shown, on: boolean, lit: boolean, seconds: number, feels = 0.45): void => {
  pull(value.alpha, on ? 1 : 0, feel(feels, 1), seconds);
  pull(value.lit, lit ? 1 : 0, feel(0.25, 1), seconds);
};

export function stepWeatherLook(look: WeatherLook, world: World, playing: boolean, seconds: number): void {
  const { weather, boat, paper } = world;
  pull(look.present, playing ? 1 : 0, feel(1.2, 1), seconds);
  const present = clamp(look.present.x, 0, 1);
  const { sea } = look;
  sea.tide = world.sea.tide * present;
  sea.swell = lerp(1, world.sea.swell, present);
  sea.bore = world.sea.bore;
  world.sea.ridges.forEach((ridge, index) => Object.assign(sea.ridges[index]!, { x: ridge.x, height: ridge.height * present, face: ridge.face }));

  weather.waves.forEach((wave, index) => {
    // Its lip shows early where light shines through it; in the dark, only as it arrives.
    const near = Math.abs(wave.x - boat.x) < 2.6;
    pull(look.foam[index]!, wave.on && wave.breaking ? (wave.lit || near ? 1 : 0.12) : 0, feel(0.35, 1), seconds);
  });
  weather.reefs.forEach((reef, index) => fade(look.reefs[index]!, playing && reef.on, reef.lit, seconds, 0.8));
  fade(look.wreck, playing && weather.wreck.on, weather.wreck.lit, seconds, 0.8);
  pull(look.wreck.chain, weather.wreck.caught ? 1 : 0, feel(0.5, 0.8), seconds);
  weather.logs.forEach((log, index) => fade(look.logs[index]!, playing && log.on, log.lit, seconds));
  weather.jellies.forEach((jelly, index) => fade(look.jellies[index]!, playing && jelly.on, jelly.lit, seconds));
  weather.cracks.forEach((crack, index) => fade(look.cracks[index]!, playing && crack.on, crack.lit, seconds));

  const { orca } = weather;
  const seen = look.orca;
  // Coming up after a long rest it starts far off, unseen.
  fade(seen, playing && orca.mode !== 'away' && !(orca.mode === 'dive' && orca.time > 0.8), orca.lit || orca.mode === 'breach', seconds);
  const [dx, dy] = [orca.x - seen.x, orca.y - seen.y];
  if (seen.alpha.x < 0.02) Object.assign(seen.yaw, { x: dx >= 0 ? 0 : Math.PI, v: 0 });
  else {
    const facing = Math.abs(dx) > 0.004 ? (dx >= 0 ? 0 : Math.PI) : Math.round(seen.yaw.x / Math.PI) * Math.PI;
    pull(seen.yaw, seen.yaw.x + wrapAngle(facing - seen.yaw.x), feel(0.6, 1), seconds);
  }
  const climb = orca.mode === 'breach' ? clamp(Math.atan2(dy, Math.abs(dx) + 0.01), -1.2, 1.2) : clamp(Math.atan2(dy, Math.abs(dx) + 0.05), -0.4, 0.4);
  pull(seen.pitch, seen.alpha.x < 0.02 ? 0 : climb, feel(0.3, 1), seconds);
  pull(seen.jaw, orca.mode === 'breach' ? 1 : 0, feel(0.25, 0.9), seconds);
  seen.swim += (3 + Math.min(Math.hypot(dx, dy) / seconds, 8)) * seconds;
  seen.x = orca.x;
  seen.y = orca.y;

  fade(look.spout, playing && weather.spout.on, weather.spout.lit, seconds, 0.7);
  look.spout.spin += 7 * seconds;

  const { squid } = weather;
  const under = squid.mode === 'deep' || squid.mode === 'arms' || squid.mode === 'eye' || (squid.mode === 'leave' && squid.time < 0.8);
  fade(look.squid, playing && under, squid.lit, seconds, 0.8);
  if (look.squid.alpha.x < 0.02) look.squid.x = squid.x;
  else look.squid.x = towards(look.squid.x, squid.x, 8 * seconds);
  pull(look.squid.open, squid.mode === 'eye' ? 1 : squid.mode === 'deep' || squid.mode === 'arms' ? 0.22 : 0, feel(0.6, 0.8), seconds);
  squid.arms.forEach((arm, index) => {
    const view = look.squid.arms[index]!;
    const out = playing && arm.mode !== 'off' && !(arm.mode === 'back' && arm.time > SQUID.back * 0.6);
    fade(view, out, arm.lit, seconds, 0.3);
    const x = squid.x + arm.offset;
    if (view.alpha.x < 0.02) Object.assign(view, { x, side: arm.offset >= 0 ? 1 : -1 });
    else view.x = towards(view.x, x, 9 * seconds);
    pull(view.rise, arm.mode === 'rise' ? smooth(0, SQUID.rise * 0.7, arm.time) : arm.mode === 'slap' ? 0.75 : 0, feel(0.35, 0.8), seconds);
    // It winds back, then comes down on the boat.
    pull(view.bend, arm.mode === 'slap' ? 1 : arm.mode === 'rise' ? -0.3 * smooth(SQUID.rise * 0.6, SQUID.rise, arm.time) : 0, feel(arm.mode === 'slap' ? 0.18 : 0.4, 0.85), seconds);
  });

  pull(look.paper, playing && (paper.mode === 'flying' || (paper.mode === 'caught' && paper.time < 0.2)) ? 1 : 0, feel(0.4, 1), seconds);
  // A new strike is placed while nothing of the last one shows.
  if (look.flash.x < 0.02) look.bolt = weather.bolt;
  pull(look.flash, playing && weather.flash < 0.12 ? 1 : 0, feel(0.22, 1), seconds);
}

/** The weather as plain numbers. Every pool is of a fixed length, so two frames can be mixed. */
export interface WeatherPose {
  /** How hard it rains and how dark the storm is, how cold it is, and a flash of lightning with where it struck. */
  rain: number;
  cold: number;
  flash: number;
  bolt: number;
  reefs: { x: number; alpha: number; lit: number }[];
  /** The wreck, and where on the sea bed its chain is snagged. */
  wreck: { x: number; alpha: number; lit: number; chain: number; snag: number };
  logs: { x: number; roll: number; alpha: number; lit: number }[];
  jellies: { x: number; y: number; alpha: number; lit: number }[];
  cracks: { x: number; open: number; alpha: number; lit: number }[];
  orca: { x: number; y: number; yaw: number; pitch: number; jaw: number; swim: number; alpha: number; lit: number };
  spout: { x: number; lift: number; spin: number; alpha: number; lit: number };
  squid: { x: number; open: number; alpha: number; lit: number; arms: { x: number; offset: number; rise: number; bend: number; alpha: number; lit: number }[] };
  paper: { x: number; y: number; alpha: number };
}

export interface SeaPose {
  tide: number;
  swell: number;
  ice: number;
  ridges: { x: number; height: number; face: number; foam: number }[];
  bore: { x: number; height: number };
}

const faded = () => ({ x: 0, alpha: 0, lit: 0 });

export const newWeatherPose = (): WeatherPose => ({
  rain: 0,
  cold: 0,
  flash: 0,
  bolt: 0,
  reefs: Array.from({ length: REEF.count }, faded),
  wreck: { ...faded(), chain: 0, snag: 0 },
  logs: Array.from({ length: LOG.count }, () => ({ ...faded(), roll: 0 })),
  jellies: Array.from({ length: JELLY.count }, () => ({ ...faded(), y: -5 })),
  cracks: Array.from({ length: CRACK.count }, () => ({ ...faded(), open: 0 })),
  orca: { x: 0, y: -6, yaw: 0, pitch: 0, jaw: 0, swim: 0, alpha: 0, lit: 0 },
  spout: { x: 0, lift: 0, spin: 0, alpha: 0, lit: 0 },
  squid: { x: 0, open: 0, alpha: 0, lit: 0, arms: Array.from({ length: SQUID.count }, () => ({ x: 0, offset: 1, rise: 0, bend: 0, alpha: 0, lit: 0 })) },
  paper: { x: 0, y: 0, alpha: 0 },
});

export const newSeaPose = (): SeaPose => ({ tide: 0, swell: 1, ice: 0, ridges: Array.from({ length: RIDGES }, () => ({ x: 0, height: 0, face: -1, foam: 0 })), bore: { x: 0, height: 0 } });

const unit = (value: Spring) => clamp(value.x, 0, 1);

export function captureWeather(world: World, look: WeatherLook, sea: SeaPose, out: WeatherPose): void {
  const { weather } = world;
  const present = unit(look.present);
  sea.tide = look.sea.tide;
  sea.swell = look.sea.swell;
  sea.ice = iceOf(weather) * present;
  sea.bore.x = world.sea.bore.x;
  sea.bore.height = world.sea.bore.height;
  look.sea.ridges.forEach((ridge, index) => Object.assign(sea.ridges[index]!, { x: ridge.x, height: ridge.height, face: ridge.face, foam: unit(look.foam[index]!) * present }));

  out.rain = weather.kind === 'hurricane' ? weather.strength * present : 0;
  out.cold = sea.ice;
  out.flash = unit(look.flash);
  out.bolt = look.bolt;
  weather.reefs.forEach((reef, index) => Object.assign(out.reefs[index]!, { x: reef.x, alpha: unit(look.reefs[index]!.alpha), lit: unit(look.reefs[index]!.lit) }));
  Object.assign(out.wreck, { x: weather.wreck.x, alpha: unit(look.wreck.alpha), lit: unit(look.wreck.lit), chain: unit(look.wreck.chain), snag: weather.wreck.x + weather.wreck.way * DIVE.snag.dx });
  weather.logs.forEach((log, index) => Object.assign(out.logs[index]!, { x: log.x, roll: world.time * 0.6 + index * 2, alpha: unit(look.logs[index]!.alpha), lit: unit(look.logs[index]!.lit) }));
  weather.jellies.forEach((jelly, index) => Object.assign(out.jellies[index]!, { x: jelly.x, y: jelly.y, alpha: unit(look.jellies[index]!.alpha), lit: unit(look.jellies[index]!.lit) }));
  weather.cracks.forEach((crack, index) => Object.assign(out.cracks[index]!, { x: crack.x, open: crack.open, alpha: unit(look.cracks[index]!.alpha), lit: unit(look.cracks[index]!.lit) }));
  const { orca } = look;
  Object.assign(out.orca, { x: orca.x, y: orca.y, yaw: orca.yaw.x, pitch: orca.pitch.x, jaw: unit(orca.jaw), swim: orca.swim, alpha: unit(orca.alpha), lit: unit(orca.lit) });
  Object.assign(out.spout, { x: weather.spout.x, lift: weather.spout.lift, spin: look.spout.spin, alpha: unit(look.spout.alpha), lit: unit(look.spout.lit) });
  const { squid } = look;
  Object.assign(out.squid, { x: squid.x, open: unit(squid.open), alpha: unit(squid.alpha), lit: unit(squid.lit) });
  squid.arms.forEach((arm, index) => {
    Object.assign(out.squid.arms[index]!, {
      x: arm.x,
      offset: arm.side,
      rise: unit(arm.rise),
      bend: clamp(arm.bend.x, -1, 1.2),
      alpha: unit(arm.alpha),
      lit: unit(arm.lit),
    });
  });
  Object.assign(out.paper, { x: world.paper.x, y: world.paper.y + world.sea.tide, alpha: unit(look.paper) });
}
