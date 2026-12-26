import { useEffect, useState } from 'react';
import type { PhaseComparisonResponse } from '../contracts';
import type { MutationResult } from '../lib/apiErrors';

export type ComparisonState =
  | { status: 'idle' }
  /** `previous` is the answer to the choice made before this one, when there is one. */
  | { status: 'loading'; previous: PhaseComparisonResponse | null }
  | { status: 'ready'; comparison: PhaseComparisonResponse }
  | { status: 'error'; message: string };

type Settled = Extract<ComparisonState, { status: 'ready' | 'error' }>;

type CompareFn = (phaseIds: readonly string[]) => Promise<MutationResult<PhaseComparisonResponse>>;

/**
 * Asks for the figures of the chosen homes (null: nothing to ask) and follows the choice as it changes.
 * `dataVersion` is anything that changes when the phases the comparison was computed from change
 * (e.g. the reloaded timeline): the comparison is asked for again, and the old answer stays on
 * screen until the new one arrives, so nothing flickers and nothing stays stale.
 */
export function usePhaseComparison(compare: CompareFn, phaseIds: readonly string[] | null, dataVersion?: unknown): ComparisonState {
  const [settled, setSettled] = useState<{ key: string; state: Settled } | null>(null);
  // The choice as one value, so that a new array of the same homes does not ask again.
  const key = phaseIds ? phaseIds.join(',') : null;

  useEffect(() => {
    if (key === null) return;
    let cancelled = false;
    void compare(key.split(',')).then((result) => {
      if (cancelled) return;
      setSettled({
        key,
        state: result.ok ? { status: 'ready', comparison: result.value } : { status: 'error', message: result.failure.message },
      });
    });
    return () => {
      cancelled = true;
    };
  }, [compare, key, dataVersion]);

  if (key === null) return { status: 'idle' };
  if (settled?.key === key) return settled.state;
  return { status: 'loading', previous: settled?.state.status === 'ready' ? settled.state.comparison : null };
}
