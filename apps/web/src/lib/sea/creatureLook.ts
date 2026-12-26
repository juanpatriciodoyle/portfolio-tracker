/**
 * How this trip's friend, its rare sight, the crab and the key cue look: each fades in and out, and is placed only while it
 * cannot be seen, or swims to where it goes. Stepped with the rules; the drawing reads only the plain numbers.
 */
import { CRAB } from './crab';
import { bedHeight } from './ground';
import { boatToWorld } from './hull';
import { clamp, feel, lerp, pull, spring, towards, wrapAngle, type Spring } from './math';
import { RESCUE } from './rescue';
import { carried, SIGHT } from './sight';
import { waveHeight, type Sea } from './water';
import { HOUSE_FLOOR } from './mother';
import { atSea, PLACES, playable, type World } from './world';

export interface CreatureLook {
  /** `atHome` while it lies on the porch, which stands further off as the camera leaves. */
  dog: { alpha: Spring; aboard: Spring; yaw: Spring; bark: Spring; crate: Spring; x: number; y: number; z: number; atHome: boolean };
  turtle: { alpha: Spring; beside: Spring; net: Spring; yaw: Spring; x: number; y: number; z: number; swim: number };
  fisher: { alpha: Spring; beside: Spring; lamp: Spring; yaw: Spring; x: number; y: number; z: number };
  whale: { alpha: Spring; blow: Spring; yaw: Spring; x: number; y: number; z: number };
  ghost: { alpha: Spring; lamps: Spring[]; x: number; y: number; z: number };
  meteors: { alpha: Spring; x: number; time: number };
  crab: { alpha: Spring; claws: Spring; x: number; y: number; z: number; yaw: Spring; stride: number };
  cue: { alpha: Spring; x: number; y: number; z: number };
}

export const GHOST_LAMPS = SIGHT.ghost.lamps;

const at = (x = 0) => ({ alpha: spring(), x, y: 0, z: 0 });

export const newCreatureLook = (): CreatureLook => ({
  dog: { ...at(), aboard: spring(), yaw: spring(), bark: spring(), crate: spring(1), atHome: false },
  turtle: { ...at(), beside: spring(), net: spring(1), yaw: spring(), swim: 0 },
  fisher: { ...at(), beside: spring(), lamp: spring(), yaw: spring() },
  whale: { ...at(), blow: spring(), yaw: spring() },
  ghost: { ...at(), lamps: Array.from({ length: GHOST_LAMPS }, () => spring()) },
  meteors: { alpha: spring(), x: 0, time: 0 },
  crab: { ...at(PLACES.mooring), claws: spring(), yaw: spring(), stride: 0 },
  cue: { ...at() },
});

/** Where the dog lies when it lives at home, on the porch. */
const HOME_DOG = { x: PLACES.house - 1.45, y: HOUSE_FLOOR, z: -0.95 } as const;
/** How far along the boat, above its floor and across it, the dog sits. */
const DOG_SEAT = { x: 1.55, y: 0.5, z: -0.3 } as const;
/** How far back along their way the fisherman's skiff keeps, and the turtle swims in front of them. */
const SKIFF = { after: 4.2 } as const;
const TURTLE = { front: 1.3, after: 2.4, depth: -0.18 } as const;

/** The angle reached the short way round. */
const near = (from: number, to: number) => from + wrapAngle(to - from);

/** The boat as it lies on the water, so that whoever is aboard is drawn on it. */
export interface Floating {
  y: number;
  tilt: number;
  yaw: number;
  roll: number;
}

export function stepCreatureLook(look: CreatureLook, world: World, playing: boolean, floating: Floating, sea: Sea, seconds: number): void {
  const { boat, time, rescue, aboard, sight, crab, cue, memory, phase } = world;
  const water = (x: number, z = 0) => waveHeight(x, z, time, sea);
  const onBoard = (x: number, y: number, z: number) => boatToWorld({ x: boat.x, ...floating }, x, y - 0.12, z);
  const friend = playing && playable(phase) ? rescue.who : rescue.state === 'saved' ? rescue.who : null;
  /** Which way to be turned to face the boat from `x`. */
  const facingBoat = (x: number) => (boat.x >= x ? 0 : Math.PI);
  const side = boat.facing;

  // The dog: on its crate, then lifted aboard; saved on an earlier trip, on the porch.
  {
    const dog = look.dog;
    const here = friend === 'dog' && (rescue.state === 'adrift' || rescue.state === 'saved' || (rescue.state === 'lost' && rescue.time < 1.5));
    const home = memory.saved.includes('dog') && !aboard.dog && !here;
    if (here || home) dog.atHome = home;
    pull(dog.alpha, here || home ? 1 : 0, feel(0.6, 1), seconds);
    const lifted = here && (rescue.state === 'saved' || aboard.dog) ? 1 : 0;
    if (dog.alpha.x < 0.02) {
      dog.aboard.x = lifted;
      dog.crate.x = here && !lifted ? 1 : 0;
    }
    pull(dog.aboard, lifted, feel(0.7, 1), seconds);
    pull(dog.crate, here && !lifted ? 1 : 0, feel(0.7, 1), seconds);
    if (here) {
      const crate = { x: rescue.x, y: water(rescue.x, RESCUE.depth.dog) + 0.3, z: RESCUE.depth.dog };
      const seat = onBoard(DOG_SEAT.x, DOG_SEAT.y, DOG_SEAT.z);
      const part = clamp(dog.aboard.x, 0, 1);
      dog.x = lerp(crate.x, seat.x, part);
      dog.y = lerp(crate.y, seat.y, part) + Math.sin(Math.PI * part) * 0.7;
      dog.z = lerp(crate.z, seat.z, part);
      pull(dog.yaw, near(dog.yaw.x, part > 0.5 ? floating.yaw : facingBoat(rescue.x)), feel(0.5, 1), seconds);
    } else if (home) {
      if (dog.alpha.x < 0.02) Object.assign(dog, HOME_DOG);
      pull(dog.yaw, near(dog.yaw.x, -0.4), feel(0.5, 1), seconds);
    }
    pull(dog.bark, time - world.barked < 0.7 ? 1 : 0, feel(0.2, 0.7), seconds);
  }

  // The turtle: caught in its net, then swimming beside them until its shell is used.
  {
    const turtle = look.turtle;
    const here = friend === 'turtle' && (rescue.state === 'adrift' || (rescue.state === 'saved' && aboard.turtle) || (rescue.state === 'lost' && rescue.time < 1.5));
    pull(turtle.alpha, here ? 1 : 0, feel(0.6, 1), seconds);
    const free = rescue.state === 'saved' ? 1 : 0;
    if (turtle.alpha.x < 0.02) {
      turtle.beside.x = free;
      turtle.net.x = free ? 0 : 1;
    }
    pull(turtle.beside, free, feel(1.4, 1), seconds);
    pull(turtle.net, free ? 0 : 1, feel(0.7, 1), seconds);
    if (rescue.who === 'turtle') {
      const part = clamp(turtle.beside.x, 0, 1);
      const caught = { x: rescue.x, y: water(rescue.x, RESCUE.depth.turtle) - 0.1, z: RESCUE.depth.turtle };
      const along = { x: boat.x - side * TURTLE.after, y: water(boat.x - side * TURTLE.after, TURTLE.front) + TURTLE.depth, z: TURTLE.front };
      turtle.x = lerp(caught.x, along.x, part);
      turtle.y = lerp(caught.y, along.y, part) - (1 - clamp(turtle.alpha.x, 0, 1)) * (free ? 0.8 : 0);
      turtle.z = lerp(caught.z, along.z, part);
    }
    turtle.swim += (free ? 3 + Math.abs(boat.vx) : 1.2) * seconds;
    pull(turtle.yaw, near(turtle.yaw.x, turtle.beside.x > 0.5 ? (side === 1 ? 0 : Math.PI) : facingBoat(rescue.x)), feel(0.7, 1), seconds);
  }

  // The fisherman: dark until a light finds his lamp, then sailing beside them.
  {
    const fisher = look.fisher;
    const here = friend === 'fisher' && (rescue.state === 'adrift' || rescue.state === 'saved' || (rescue.state === 'lost' && rescue.time < 1.5));
    pull(fisher.alpha, here ? 1 : 0, feel(0.6, 1), seconds);
    const lit = rescue.state === 'saved' ? 1 : 0;
    if (fisher.alpha.x < 0.02) fisher.beside.x = lit;
    pull(fisher.beside, lit, feel(1.8, 1), seconds);
    pull(fisher.lamp, rescue.who === 'fisher' ? (lit ? 1 : clamp(rescue.progress, 0, 1) * 0.5) : 0, feel(0.5, 1), seconds);
    if (rescue.who === 'fisher') {
      const part = clamp(fisher.beside.x, 0, 1);
      const still = { x: rescue.x, z: RESCUE.depth.fisher };
      const along = { x: boat.x - side * SKIFF.after, z: RESCUE.depth.fisher };
      fisher.x = lerp(still.x, along.x, part);
      fisher.z = lerp(still.z, along.z, part);
      fisher.y = water(fisher.x, fisher.z);
    }
    pull(fisher.yaw, near(fisher.yaw.x, fisher.beside.x > 0.5 ? (side === 1 ? 0 : Math.PI) : facingBoat(rescue.x)), feel(0.9, 1), seconds);
  }

  // The rare sights.
  {
    const whale = look.whale;
    const on = playing && sight.kind === 'whale' && sight.state === 'on';
    pull(whale.alpha, on ? 1 : 0, feel(0.7, 1), seconds);
    if (sight.kind === 'whale') {
      const up = carried(sight).lift / SIGHT.whale.lift;
      whale.x = boat.x;
      // Its back just under their keel, and up with them as it lifts the boat.
      whale.y = water(boat.x) - 1.79 + SIGHT.whale.lift * up;
      whale.z = -0.25;
      pull(whale.yaw, near(whale.yaw.x, side === 1 ? 0 : Math.PI), feel(0.8, 1), seconds);
    }
    pull(whale.blow, on && sight.time > 1.6 && sight.time < 2.8 ? 1 : 0, feel(0.35, 0.8), seconds);

    const ghost = look.ghost;
    const appearing = playing && sight.kind === 'ghost' && sight.state === 'on';
    pull(ghost.alpha, appearing ? 1 : 0, feel(1.4, 1), seconds);
    if (sight.kind === 'ghost') Object.assign(ghost, { x: sight.x, y: water(sight.x, -7), z: -7 });
    ghost.lamps.forEach((lamp, index) => pull(lamp, appearing && index < sight.lamps ? 1 : 0, feel(0.45, 0.8), seconds));

    const meteors = look.meteors;
    const raining = playing && sight.kind === 'meteors' && sight.state === 'on';
    pull(meteors.alpha, raining ? 1 : 0, feel(1.2, 1), seconds);
    // It keeps its own clock while it shows, and the last of it while it fades.
    if (raining) {
      meteors.time = sight.time;
      meteors.x = boat.x;
    }
  }

  // The crab.
  {
    const view = look.crab;
    pull(view.alpha, playing && atSea(boat.x) ? 1 : 0, feel(0.8, 1), seconds);
    const before = view.x;
    view.x = view.alpha.x < 0.02 ? crab.x : towards(view.x, crab.x, 6 * seconds);
    view.z = CRAB.z;
    view.y = bedHeight(view.x, CRAB.z) + 0.1;
    // Its legs go with its pace, never so fast that they blur.
    view.stride += Math.min(Math.abs(view.x - before) * 5, 16 * seconds);
    pull(view.claws, crab.posed > 0 ? 1 : 0, feel(0.45, 0.7), seconds);
    pull(view.yaw, near(view.yaw.x, crab.walking ? crab.way * 0.25 : 0), feel(0.6, 1), seconds);
  }

  // The key cue: placed while unseen, then following its thing.
  {
    const view = look.cue;
    const shown = playing && cue.now !== null;
    // Slow enough to come up that its first frame is all but unseen: it is put in place as it appears.
    pull(view.alpha, shown ? 1 : 0, feel(0.55, 1), seconds);
    if (cue.now === null) return;
    if (view.alpha.x < 0.05) Object.assign(view, { x: cue.x, y: cue.y, z: cue.z });
    else {
      view.x = towards(view.x, cue.x, 14 * seconds);
      view.y = towards(view.y, cue.y, 14 * seconds);
      view.z = towards(view.z, cue.z, 6 * seconds);
    }
  }
}
