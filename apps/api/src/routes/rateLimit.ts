import { Router, type RequestHandler } from 'express';
import { SlidingWindowRateLimiter } from '../application/limits';
import { RATE_LIMITS } from '../application/rateLimits';
import type { ApiErrorResponse } from '../contracts';
import { sessionOf } from './http';

export const TOO_MANY_REQUESTS_MESSAGE = 'Too many requests. Wait a moment and try again.';

/** Refuses with 429 once `keyOf` the request has used up its allowance. */
export function rateLimit(limiter: SlidingWindowRateLimiter, keyOf: (req: Parameters<RequestHandler>[0]) => string): RequestHandler {
  return (req, res, next) => {
    const decision = limiter.tryAcquire(keyOf(req));
    if (decision.allowed) return next();
    res.setHeader('Retry-After', String(decision.retryAfterSeconds));
    res.status(429).json({ error: TOO_MANY_REQUESTS_MESSAGE } satisfies ApiErrorResponse);
  };
}

export const addressOf = (req: Parameters<RequestHandler>[0]): string => req.ip ?? 'unknown';

const personOrAddress = (req: Parameters<RequestHandler>[0]): string => {
  const session = sessionOf(req);
  return session ? `user:${session.userId}` : `ip:${addressOf(req)}`;
};

/** The limits on the whole API and on its two costly calls. Mount under /api, after the health checks, which are exempt. */
export function createApiRateLimits(now: () => number = Date.now): Router {
  const router = Router();
  const limit = (allowance: { limit: number; windowMs: number }) => rateLimit(new SlidingWindowRateLimiter({ ...allowance, now }), personOrAddress);
  router.use(limit(RATE_LIMITS.general));
  router.get('/market/search', limit(RATE_LIMITS.marketSearch));
  router.post('/user/sync-inflation', limit(RATE_LIMITS.inflationRefresh));
  return router;
}
