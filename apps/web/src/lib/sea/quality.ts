/**
 * Keeping the picture smooth on a slower computer: when frames keep arriving late, the drawing gives up some sharpness,
 * then the shadows and the lens, then the reflections. It never climbs back, so it cannot flutter between the two. Pure: given the time each frame took.
 */
export interface Quality {
  /** 0 is everything; higher gives up more. */
  level: number;
  /** Frames counted in this stretch, and the time they took. */
  frames: number;
  seconds: number;
}

export const QUALITY = {
  levels: 3,
  /** Frames watched before judging. */
  stretch: 120,
  /** A stretch whose frames average longer than this is too slow: under 50 a second. */
  slow: 1 / 50,
  /** A frame later than this is a tab set aside or a pause, not a slow machine. */
  pause: 0.25,
} as const;

export const newQuality = (): Quality => ({ level: 0, frames: 0, seconds: 0 });

export function judge(quality: Quality, seconds: number): number {
  if (quality.level >= QUALITY.levels || seconds > QUALITY.pause || seconds <= 0) return quality.level;
  quality.frames += 1;
  quality.seconds += seconds;
  if (quality.frames >= QUALITY.stretch) {
    if (quality.seconds / quality.frames > QUALITY.slow) quality.level += 1;
    quality.frames = 0;
    quality.seconds = 0;
  }
  return quality.level;
}
