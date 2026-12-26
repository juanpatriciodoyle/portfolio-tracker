/**
 * The paper lantern she sends over the sea when theirs goes out, once a trip. Catching it relights theirs.
 */
import { towards } from './math';

export interface Paper {
  mode: 'none' | 'waiting' | 'flying' | 'caught';
  time: number;
  x: number;
  y: number;
}

export const PAPER = { delay: 1.5, speed: 6.5, from: 14, high: 3.6, catch: 2.5, reach: 0.9 } as const;

export const newPaper = (): Paper => ({ mode: 'none', time: 0, x: 0, y: PAPER.high });

export function stepPaper(paper: Paper, sea: { boatX: number; dark: boolean; atSea: boolean }, seconds: number): 'sent' | 'caught' | null {
  paper.time += seconds;
  if (paper.mode === 'none') {
    if (sea.dark && sea.atSea) Object.assign(paper, { mode: 'waiting', time: 0 });
  } else if (paper.mode === 'waiting') {
    if (paper.time >= PAPER.delay) {
      // From home, over their wake.
      Object.assign(paper, { mode: 'flying', time: 0, x: sea.boatX - PAPER.from, y: PAPER.high });
      return 'sent';
    }
  } else if (paper.mode === 'flying') {
    paper.x = towards(paper.x, sea.boatX, PAPER.speed * seconds);
    paper.y = towards(paper.y, PAPER.catch, 0.5 * seconds);
    if (Math.abs(paper.x - sea.boatX) < PAPER.reach) {
      paper.mode = 'caught';
      paper.time = 0;
      return 'caught';
    }
  }
  return null;
}
