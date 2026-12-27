/** What home grows by: two things for each trip won, in this order, kept until the page is reloaded. */
import { lerp, smooth } from './math';

export const GIFTS = ['patuju', 'hammock', 'fileteado', 'lights', 'oven', 'swing', 'sapling', 'macaw', 'telescope', 'blossom'] as const;
export type Gift = (typeof GIFTS)[number];

export const GIFTS_A_TRIP = 2;

/** Where the clay oven stands, once won. Its mouth looks towards us. */
export const CLAY_OVEN = { x: -9.76, z: -1.7 } as const;

/** Whether that many trips won have brought it. */
export const isWon = (gift: Gift, trips: number): boolean => GIFTS.indexOf(gift) < trips * GIFTS_A_TRIP;

/** How far one of them has come in, from a list in the order of `GIFTS`. */
export const amountOf = (gifts: readonly number[], gift: Gift): number => gifts[GIFTS.indexOf(gift)] ?? 0;

/** The young toborochi beside the grown one. */
const YOUNG = 0.52;

/**
 * The toborochi, from the young tree to the same one grown and in full flower: how big it stands, how swollen its trunk
 * is, and how much of its leaves and of its flowers it wears.
 */
export function toborochiAt(sapling: number, blossom: number): { size: number; girth: number; leaves: number; flowers: number } {
  return { size: Math.max(sapling, blossom) * lerp(YOUNG, 1, blossom), girth: lerp(0.62, 1, blossom), leaves: lerp(1, 0.3, blossom), flowers: blossom };
}

/** How far the `index`th of `count` has opened when the whole has come in by `amount`: one after another, all by the end. */
export function inTurn(index: number, count: number, amount: number): number {
  const start = (index / count) * 0.55;
  return smooth(start, start + 0.45, amount);
}
