/** A thing moving from one place to another: a settled spring, no overshoot. The stylesheet's `--spring-move` is the same curve. */
export const MOVE = { type: 'spring', visualDuration: 0.35, bounce: 0 } as const;

/** A dialog going away: shorter than its arrival. The stylesheet's `--motion-quick` and `--ease-out`. */
export const LEAVE = { duration: 0.15, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] };
