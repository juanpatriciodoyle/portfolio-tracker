/**
 * Where the camera looks, and how a place in the world falls on the screen. The camera never tilts: it looks straight
 * ahead from `eye` metres above the water, and its lens is shifted so that the waterline sits `line` pixels down.
 */
import { FLOOR } from './dance';
import { clamp, smooth } from './math';
import { DANCE_ON } from './sound';
import { CLIMB } from './step';
import { floorY, PANEL } from './tower';
import { PLACES, type World } from './world';

/** The vertical field of view, in degrees. */
export const FOV = 30;

export interface View {
  width: number;
  height: number;
  /** The bottom of the words and the card, in pixels from the top: at rest the scene stays below it. */
  bottom: number;
}

export interface Frame {
  x: number;
  /** Pixels for a metre, where the game is played. */
  ppm: number;
  line: number;
  eye: number;
}

/**
 * Where the camera wants to be. `focus` is a height in the world that it rises to: `line` and `eye` are then counted
 * from that height, not from the water. At 0 it is a plain frame.
 */
export interface Goal extends Frame {
  focus: number;
}

/** How far the camera stands from the plane of play, in metres. */
export const distanceOf = (frame: Frame, view: View): number => view.height / frame.ppm / (2 * Math.tan((FOV * Math.PI) / 360));

export function project(frame: Frame, view: View, x: number, y: number, z = 0): { sx: number; sy: number; scale: number } {
  const distance = distanceOf(frame, view);
  const scale = distance / Math.max(1, distance - z);
  const horizon = frame.line - frame.eye * frame.ppm;
  return { sx: view.width / 2 + (x - frame.x) * frame.ppm * scale, sy: horizon - (y - frame.eye) * frame.ppm * scale, scale };
}

/** The place in the plane of play under a point of the screen. */
export const unproject = (frame: Frame, view: View, sx: number, sy: number): { x: number; y: number } => ({
  x: frame.x + (sx - view.width / 2) / frame.ppm,
  y: (frame.line - sy) / frame.ppm,
});

/** The same, in a plane `z` metres towards us or away. */
export function unprojectAt(frame: Frame, view: View, sx: number, sy: number, z: number): { x: number; y: number } {
  const distance = distanceOf(frame, view);
  const zoom = frame.ppm * (distance / Math.max(1, distance - z));
  return { x: frame.x + (sx - view.width / 2) / zoom, y: frame.eye + (frame.line - frame.eye * frame.ppm - sy) / zoom };
}

/** The whole home shore below the words, the lighthouse small on the horizon. */
export function restFrame(view: View): Goal {
  const ppm = clamp(view.width / 45, 22, 46);
  return {
    x: PLACES.house + (0.3 * view.width) / ppm,
    ppm,
    line: clamp(view.bottom + 4.4 * ppm, view.height * 0.7, view.height - 2.1 * ppm),
    eye: 2.3,
    focus: 0,
  };
}

/** The island from the pier: the family and the whole lighthouse. */
const atPier = (view: View): Goal => ({ x: PLACES.lighthouse - 4.2, ppm: Math.min(view.width / 30, view.height / 18), line: view.height * 0.76, eye: 4.6, focus: 0 });

/** Close on the tower where he is, or the floor whose lock is before him. */
function onStairs(world: World, view: View): Goal {
  const { tower } = world;
  // Closer for a lock, whose small pieces must read; further for the day's word, which is written beside the tower.
  const ppm = tower.bar === 'word' ? Math.min(view.width / 8.5, view.height / 5.4) : Math.min(view.width / 7, view.height / 4.6);
  // The day's word is written beside the tower: the tower makes room for it.
  const aside = tower.bar === 'word' && tower.open === 0 ? (0.19 * view.width) / ppm : 0;
  return { x: PLACES.lighthouse + aside, ppm, line: view.height * 0.52, eye: 0.3, focus: floorY(clamp(tower.climb, 0, 3)) + PANEL.above };
}

/** Where the camera wants to be: the springs take it there. */
export function cameraGoal(world: World, view: View, playing: boolean): Goal {
  if (!playing) return restFrame(view);
  const { boat, phase, tower, weather } = world;
  const wide = Math.min(view.width / 26, view.height / 15);
  switch (phase) {
    case 'lamp':
      // With him up the tower once he is in; until then, from the pier.
      return tower.climb > -0.6 ? onStairs(world, view) : atPier(view);
    case 'boarding':
      // A moment with him at the top, then back to the pier as the tower closes round him.
      return world.since < CLIMB.look ? onStairs(world, view) : atPier(view);
    case 'dawn':
    case 'morning':
      // In close on the sand while they dance.
      if (phase === 'dawn' || world.since < DANCE_ON) return { x: FLOOR - 0.6, ppm: Math.min(view.width / 17, view.height / 10), line: view.height * 0.66, eye: 2.2, focus: 0 };
      return { x: PLACES.mooring - 4.5, ppm: Math.min(view.width / 30, view.height / 17), line: view.height * 0.68, eye: 3, focus: 0 };
    case 'ashore':
      return { x: -0.6, ppm: Math.min(view.width / 26, view.height / 15), line: view.height * 0.68, eye: 2.6, focus: 0 };
    default: {
      const ahead = clamp(boat.vx * 1.2, -4.5, 4.5) + (phase === 'washing' ? -2 : boat.facing * 1.8);
      const frame = { x: boat.x + ahead, ppm: clamp(wide, 30, 84), line: view.height * 0.56, eye: 3.1, focus: 0 };
      // Back and up a little for the squid, to see its arms and the eye below.
      const { mode } = weather.squid;
      if (weather.kind === 'hurricane' && (mode === 'deep' || mode === 'arms' || mode === 'eye')) {
        frame.x = boat.x + boat.facing * 0.6;
        frame.ppm *= 0.92;
        frame.line = view.height * 0.47;
      }
      // Leaning in on danger.
      const lunge = world.sharks.find((shark) => shark.mode === 'lunge');
      if (lunge) {
        frame.x += (boat.x + lunge.x) / 2 - frame.x > 0 ? 0.6 : -0.6;
        frame.ppm *= 1.09;
        frame.line -= view.height * 0.02;
      }
      return frame;
    }
  }
}

/** What can be pointed at to start playing. The mother counts as family. */
export type Thing = 'family' | 'house' | 'lighthouse';

/** Where the pointable things are now, as plain numbers. */
export interface Landmarks {
  camera: Frame;
  boat: { x: number; y: number };
  mother: { x: number };
  home: { z: number };
  island: { z: number };
}

/** What the point of the screen is on, if anything. */
export function thingAt(sx: number, sy: number, seen: Landmarks, view: View): Thing | null {
  const inside = (left: number, right: number, bottom: number, top: number, z: number) => {
    const low = project(seen.camera, view, left, bottom, z);
    const high = project(seen.camera, view, right, top, z);
    return sx >= low.sx && sx <= high.sx && sy >= high.sy && sy <= low.sy;
  };
  const { boat, mother, home, island } = seen;
  if (inside(boat.x - 2.6, boat.x + 2.6, boat.y - 0.5, boat.y + 3.6, 0)) return 'family';
  if (inside(mother.x - 0.7, mother.x + 0.7, 0.2, 2.5, home.z)) return 'family';
  if (inside(PLACES.house - 2.6, PLACES.house + 2.6, 0.4, 5, home.z)) return 'house';
  if (inside(PLACES.lighthouse - 1.9, PLACES.lighthouse + 1.9, 1.2, 11, island.z)) return 'lighthouse';
  return null;
}

/** How small something far off is allowed to get, and the edge of the screen it keeps to. */
const FAR = 0.2;
const EDGE = 0.41;

/**
 * The island rises out of the horizon as they sail to it, and home sinks back into it behind them. The result is the
 * depth (metres, negative is away) at which the landmark standing at `x` is placed.
 */
export function depthOf(which: 'home' | 'island', frame: Frame, view: View): number {
  const x = which === 'home' ? PLACES.house : PLACES.lighthouse;
  const near = which === 'island' ? smooth(PLACES.homeHarbour + 8, PLACES.islandHarbour - 14, frame.x) : 1 - smooth(PLACES.homeHarbour + 8, PLACES.islandHarbour - 26, frame.x);
  const wanted = FAR + (1 - FAR) * near;
  const off = Math.abs(x - frame.x) * frame.ppm;
  const scale = off > 0 ? Math.min(wanted, Math.max(FAR * 0.5, (EDGE * view.width) / off)) : wanted;
  const distance = distanceOf(frame, view);
  return distance - distance / Math.min(1, scale);
}
