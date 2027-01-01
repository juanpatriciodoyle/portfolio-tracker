const MINUTE = 60_000;

/** Every request limit, in one place: at most `limit` in any `windowMs`, per signed-in person or per address. */
export const RATE_LIMITS = {
  general: { limit: 300, windowMs: MINUTE },
  marketSearch: { limit: 30, windowMs: MINUTE },
  inflationRefresh: { limit: 5, windowMs: 10 * MINUTE },
  /** Per address: every way of signing in shares it. */
  signIn: { limit: 20, windowMs: 10 * MINUTE },
  /** Per address: public, and each one is read from another site. */
  cripticos: { limit: 30, windowMs: 10 * MINUTE },
  documents: { limit: 10, windowMs: MINUTE },
} as const;
