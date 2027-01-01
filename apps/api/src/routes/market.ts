import { Router } from 'express';
import { z } from 'zod';
import type { MarketSearchService } from '../application/marketSearchService';
import type { ApiErrorResponse } from '../contracts';
import { errorName, log } from '../lib/logger';
import { parseRequest, requireUser, RequestValidationError, respondWithError } from './http';

const SEARCH_UNAVAILABLE = 'Ticker search is unavailable right now. Try again in a moment, or type the symbol yourself.';

/** Longer than any symbol or company name typed to find one. */
const MAX_QUERY_LENGTH = 64;

const searchQuery = z.object({ q: z.string().max(MAX_QUERY_LENGTH).default('') });

/** Autocomplete for the instrument a person is logging. Signed-in people only: each search costs a call to the market. */
export function createMarketRouter(market: MarketSearchService): Router {
  const router = Router();

  router.get('/market/search', requireUser, async (req, res) => {
    try {
      const { q } = parseRequest(searchQuery, req.query);
      res.json(await market.search(q));
    } catch (error) {
      if (error instanceof RequestValidationError) return respondWithError(error, res);
      log.error('market_search_failed', { error: errorName(error) });
      res.status(500).json({ error: SEARCH_UNAVAILABLE } satisfies ApiErrorResponse);
    }
  });

  return router;
}
