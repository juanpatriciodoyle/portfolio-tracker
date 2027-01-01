// GENERATED FILE: do not edit. Source of truth: apps/api/src/contracts. Run `npm run contracts:sync` at the repo root.
import { z } from 'zod';

/** `GET /api/market/search?q`: the instruments that match what has been typed. */
export const tickerMatch = z.object({
  symbol: z.string(),
  name: z.string(),
  assetClass: z.string(),
  sector: z.string(),
  price: z.number().optional(),
  currency: z.string().optional(),
});
export type TickerMatchDto = z.infer<typeof tickerMatch>;

export const marketSearchResponse = z.array(tickerMatch);
