import { useEffect, useState } from 'react';
import { arrange, type Arrangement, type ArrangementFacts } from '../lib/arrangement';
import { readArrangement, storeArrangement } from '../lib/rememberedArrangement';

interface ArrangementInput {
  userId: string;
  /** The screen that uses this is the one being looked at: leaving it lets the next visit decide again. */
  onScreen: boolean;
  /** Something covers the screen (a first-run question): nothing is decided behind it. */
  covered?: boolean;
  /** What a decision reads; null while an answer is still on its way. */
  facts: ArrangementFacts | null;
  /** How many times each source has answered: a visit decides only from answers that arrived during it. */
  answers?: readonly number[];
}

/**
 * What comes first on a screen, settled once per visit so nothing moves while someone is looking. Until it is settled the
 * screen opens the way it did last time on this device; null when that is not known either.
 */
export function useArrangement({ userId, onScreen, covered = false, facts, answers = [] }: ArrangementInput): Arrangement | null {
  const [last, setLast] = useState(() => readArrangement(userId));
  const [since, setSince] = useState<readonly number[] | null>(null);
  const [settled, setSettled] = useState<Arrangement | null>(null);

  // Settled while rendering, so no frame is drawn in an order that is about to change.
  const fresh = since !== null && answers.every((count, index) => count > since[index]);
  if (!onScreen) {
    if (since !== null) setSince(null);
    if (settled !== null) setSettled(null);
  } else if (since === null) {
    setSince(answers);
  } else if (!covered && settled === null && facts !== null && fresh) {
    setSettled(arrange(facts, last));
  }

  // What this visit settled on is what the next one opens with.
  if (onScreen && settled !== null && settled !== last) setLast(settled);
  useEffect(() => {
    if (onScreen && settled !== null) storeArrangement(userId, settled);
  }, [onScreen, settled, userId]);

  return settled ?? last;
}
