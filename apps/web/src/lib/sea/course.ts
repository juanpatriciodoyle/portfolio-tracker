/**
 * A crossing is a row of scenes, one at a time: calm water with the mate and the shooting star, the sharks, then on one
 * crossing a friend to rescue and on the other a rare sight or, most times, the wood she sees to at home; then the sign
 * of the weather and the weather itself. They are gone by distance from the harbour left behind, so stopping skips nothing and going back replays
 * nothing. Pure: the dice are given.
 */
import { PLACES } from './world';

export type Scene = 'calm' | 'sharks' | 'rescue' | 'sight' | 'wood' | 'sign' | 'weather';

/** Metres from the mouth of the harbour left behind where each begins; a friend or a sight waits at `there`. */
export const COURSE = { sharks: 14, interlude: 64, there: 74, sign: 80 } as const;
/** One trip in this many has a rare sight. */
export const SIGHT_ONE_IN = 4;

export interface Course {
  /** The crossing under way: out (1), home (-1) or none. */
  leg: 1 | -1 | 0;
  /** The furthest it has come, in metres from the harbour it left. */
  far: number;
  scene: Scene;
  /** Which crossing has this trip's friend to rescue, and which its rare sight (0 none). Drawn as the trip sets out. */
  friend: 1 | -1;
  sight: 1 | -1 | 0;
}

export const newCourse = (): Course => ({ leg: 0, far: 0, scene: 'calm', friend: 1, sight: 0 });

/** How far along a crossing going `leg` the boat is, from the harbour it left. */
export const farOn = (leg: 1 | -1, x: number): number => (leg === 1 ? x - PLACES.homeHarbour : PLACES.islandHarbour - x);
/** Where along the sea lies a place `far` metres along the crossing going `leg`. */
export const placeOn = (leg: 1 | -1, far: number): number => (leg === 1 ? PLACES.homeHarbour + far : PLACES.islandHarbour - far);

/** Whether the crossing under way is the one with neither: she sees to the wood meanwhile. */
export const woodLeg = ({ leg, friend, sight }: Course): boolean => leg !== 0 && friend !== leg && sight !== leg;

/** What the crossing is at, `course.far` along it, while the weather has not yet come. */
export function sceneAt({ leg, far, friend, sight }: Course): Scene {
  if (leg === 0 || far < COURSE.sharks) return 'calm';
  if (far >= COURSE.sign) return 'sign';
  if (far >= COURSE.interlude && friend === leg) return 'rescue';
  if (far >= COURSE.interlude && sight === leg) return 'sight';
  return far >= COURSE.interlude ? 'wood' : 'sharks';
}

/** One step: where the boat has got to, and whether the weather has come. A new leg starts at nothing. */
export function stepCourse(course: Course, leg: 1 | -1 | 0, boatX: number, weather: boolean, random: () => number): void {
  if (leg !== course.leg) {
    if (leg === 1) {
      course.friend = random() < 0.5 ? 1 : -1;
      course.sight = random() < 1 / SIGHT_ONE_IN ? (-course.friend as 1 | -1) : 0;
    }
    course.leg = leg;
    course.far = 0;
  }
  if (leg !== 0) course.far = Math.max(course.far, farOn(leg, boatX));
  course.scene = weather ? 'weather' : sceneAt(course);
}
