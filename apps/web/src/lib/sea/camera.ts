/**
 * Where the camera looks, and how a place in the world falls on the screen. The camera never tilts: it looks straight
 * ahead from `eye` metres above the water, and its lens is shifted so that the waterline sits `line` pixels down.
 */
import { clamp, smooth } from './math';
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

/** The whole home shore below the words, the lighthouse small on the horizon. */
export function restFrame(view: View): Frame {
  const ppm = clamp(view.width / 45, 22, 46);
  return {
    x: PLACES.house + (0.3 * view.width) / ppm,
    ppm,
    line: clamp(view.bottom + 4.4 * ppm, view.height * 0.7, view.height - 2.1 * ppm),
    eye: 2.3,
  };
}

/** Where the camera wants to be: the springs take it there. */
export function cameraGoal(world: World, view: View, playing: boolean): Frame {
  if (!playing) return restFrame(view);
  const { boat, phase } = world;
  const wide = Math.min(view.width / 26, view.height / 15);
  switch (phase) {
    case 'lamp':
    case 'boarding':
      return { x: PLACES.lighthouse - 4.2, ppm: Math.min(view.width / 30, view.height / 18), line: view.height * 0.76, eye: 4.6 };
    case 'dawn':
    case 'morning':
      return { x: PLACES.mooring - 4.5, ppm: Math.min(view.width / 30, view.height / 17), line: view.height * 0.68, eye: 3 };
    case 'ashore':
      return { x: -0.6, ppm: Math.min(view.width / 26, view.height / 15), line: view.height * 0.68, eye: 2.6 };
    default: {
      const ahead = clamp(boat.vx * 1.2, -4.5, 4.5) + (phase === 'washing' ? -2 : boat.facing * 1.8);
      const frame = { x: boat.x + ahead, ppm: clamp(wide, 30, 84), line: view.height * 0.56, eye: 3.1 };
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
