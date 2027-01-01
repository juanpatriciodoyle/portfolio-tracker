export type RateDecision = { readonly allowed: true } | { readonly allowed: false; readonly retryAfterSeconds: number };

/** At most `limit` accepted attempts per key in any `windowMs`. The clock is passed in. Attempts that are refused do not count. */
export class SlidingWindowRateLimiter {
  private readonly attempts = new Map<string, number[]>();
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly now: () => number;
  private sweptAt = -Infinity;

  constructor({ limit, windowMs, now }: { limit: number; windowMs: number; now: () => number }) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.now = now;
  }

  tryAcquire(key: string): RateDecision {
    const now = this.now();
    // Going through everybody costs as much as there are keys, so it is done once a window, not on every request.
    if (now - this.sweptAt >= this.windowMs) this.forgetExpired(now);

    const recent = (this.attempts.get(key) ?? []).filter((time) => time + this.windowMs > now);
    if (recent.length >= this.limit) {
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((recent[0] + this.windowMs - now) / 1000)) };
    }
    this.attempts.set(key, [...recent, now]);
    return { allowed: true };
  }

  trackedKeys(): number {
    return this.attempts.size;
  }

  private forgetExpired(now: number): void {
    this.sweptAt = now;
    for (const [key, times] of this.attempts) {
      if (times.every((time) => time + this.windowMs <= now)) this.attempts.delete(key);
    }
  }
}

/** Only so many things at once. `tryEnter` answers the function that gives the place back, or null when full. */
export class ConcurrencyGate {
  private inside = 0;

  constructor(private readonly max: number) {}

  tryEnter(): (() => void) | null {
    if (this.inside >= this.max) return null;
    this.inside += 1;
    let left = false;
    return () => {
      if (left) return;
      left = true;
      this.inside -= 1;
    };
  }
}
