/** Gets the day's críptico from our server and remembers it in this browser. */
import { cripticoDay, cripticoResponseSchema, type Criptico } from '../contracts/criptico';
import { apiRequest } from './apiClient';
import { heldFor, keeping, readKept, solving, unsolved, type Kept } from './sea/criptico';

const KEY = 'login.sea.criptico';

function read(): Kept {
  try {
    return readKept(localStorage.getItem(KEY));
  } catch {
    return readKept(null);
  }
}

function write(kept: Kept): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(kept));
  } catch {
    // Blocked storage: the clue lasts until the page is left.
  }
}

/** One request at most, and none while today's clue is still unsolved. Null when there is none to give. */
export async function dayCriptico(now: Date = new Date()): Promise<Criptico | null> {
  const kept = read();
  const today = cripticoDay(now);
  const held = heldFor(kept, today);
  if (held) return held;
  try {
    const done = kept.solved.join(',');
    const { criptico } = await apiRequest(`/api/cripticos${done ? `?done=${encodeURIComponent(done)}` : ''}`, cripticoResponseSchema);
    if (criptico) write(keeping(kept, criptico, today));
    return criptico;
  } catch {
    // Without an answer, one left unsolved still serves.
    return unsolved(kept);
  }
}

export function cripticoSolved(id: string): void {
  write(solving(read(), id));
}
