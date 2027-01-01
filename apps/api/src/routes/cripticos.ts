import { Router } from 'express';
import type { CripticoService } from '../application/cripticoService';
import type { SlidingWindowRateLimiter } from '../application/limits';
import { cripticoQuerySchema, type CripticoResponse } from '../contracts/criptico';
import type { ApiErrorResponse } from '../contracts';

/** Public: the sea game on the sign-in screen asks for the day's clue before anyone is signed in. */
export function createCripticoRouter(cripticos: Pick<CripticoService, 'next'>, limiter: SlidingWindowRateLimiter): Router {
  const router = Router();
  router.get('/cripticos', async (req, res, next) => {
    const decision = limiter.tryAcquire(req.ip ?? 'unknown');
    if (!decision.allowed) {
      res.setHeader('Retry-After', String(decision.retryAfterSeconds));
      return void res.status(429).json({ error: 'Too many requests. Wait a moment and try again.' } satisfies ApiErrorResponse);
    }
    const query = cripticoQuerySchema.safeParse(req.query);
    if (!query.success) return void res.status(400).json({ error: 'That request could not be read.' } satisfies ApiErrorResponse);
    try {
      const criptico = await cripticos.next(new Set(query.data.done?.split(',')));
      res.json({ criptico } satisfies CripticoResponse);
    } catch (error) {
      next(error);
    }
  });
  return router;
}
