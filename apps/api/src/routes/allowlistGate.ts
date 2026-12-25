import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { verifyToken } from '../lib/auth';
import { refuse } from './auth';

/**
 * A real account's session is only good while its owner is on the guest list: the token lasts weeks, the list is read
 * on every request. Demo guests have no identity to list (see `guestGate`), and a request with no session (or a bad one)
 * is left to the routes that need one.
 */
export function allowlistGate(mayKeepSession: (userId: string) => Promise<boolean>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : undefined;
    const session = token ? verifyToken(token) : null;
    if (!session || session.guest) return next();
    mayKeepSession(session.userId).then(
      (allowed) => (allowed ? next() : refuse(res, 'SESSION_REVOKED')),
      next,
    );
  };
}
