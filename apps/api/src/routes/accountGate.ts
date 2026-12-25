import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { verifyToken } from '../lib/auth';
import { refuse } from './auth';

/**
 * A real account's session is only good while the account exists and, where there is a guest list, its owner is on it:
 * the token lasts weeks, so this is asked on every request. Demo guests have no identity to list (see `guestGate`), and a request with no session (or a bad one)
 * is left to the routes that need one.
 */
export function accountGate(mayKeepSession: (userId: string) => Promise<boolean>): RequestHandler {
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
