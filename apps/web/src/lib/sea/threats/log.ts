/** High tide: logs adrift on the current, coming at the boat. Low in the water, they show in the light; hop them. */
import { emptySlot, freeSlot, passed, release, retire, type Passing, type Slot } from './passing';

export type Log = Slot;

export const LOG = { count: 3, every: 3.8, spread: 1.8, ahead: 12, drift: 1.1, clear: 0.45 } as const;

export const newLogs = (): Log[] => Array.from({ length: LOG.count }, emptySlot);

export function floatLog(logs: Log[], x: number): void {
  const log = freeSlot(logs);
  if (log) Object.assign(log, { x, on: true, off: 0, spent: false, lit: false });
}

export function stepLogs(logs: Log[], passing: Passing): void {
  for (const log of logs) {
    release(log, passing.seconds);
    if (!log.on) continue;
    const was = log.x;
    log.x -= passing.way * LOG.drift * passing.seconds;
    log.lit = passing.lit(log.x, 0.1, 0.8);
    if (!log.spent && passed(was, log.x, passing.was, passing.x)) {
      log.spent = true;
      if (passing.air < LOG.clear) passing.hurt('blow', log.x, 0);
    }
    if ((log.x - passing.x) * passing.way < -7) retire(log);
  }
}
