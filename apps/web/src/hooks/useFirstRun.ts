import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { FIRST_STEPS, type FirstStep } from '../lib/emptyAccount';
import { loadDraft, saveDraft } from '../lib/stepDraft';
import { draftStorage } from './useStepDraft';

const KEY = 'first-steps';
const firstRunSchema = z.object({ started: z.boolean(), skipped: z.array(z.enum(FIRST_STEPS)) });
type FirstRun = z.infer<typeof firstRunSchema>;

/**
 * The first steps of a new account, for this session: whether it began with an empty account, and what was put off.
 * Kept with the drafts, so a refresh remembers and signing out forgets. None of it reaches the server.
 */
export function useFirstRun(emptyAccount: boolean) {
  const [state, setState] = useState<FirstRun>(() => {
    const storage = draftStorage();
    return (storage && loadDraft(storage, KEY, firstRunSchema)?.values) ?? { started: false, skipped: [] };
  });
  // It begins the first time the account is seen empty, and lasts the rest of the session.
  if (emptyAccount && !state.started) setState({ ...state, started: true });

  useEffect(() => {
    const storage = draftStorage();
    if (storage && state.started) saveDraft(storage, KEY, { step: 0, values: state });
  }, [state]);

  const skip = useCallback((step: FirstStep) => setState((previous) => ({ ...previous, skipped: [...previous.skipped.filter((one) => one !== step), step] })), []);
  const restore = useCallback((step: FirstStep) => setState((previous) => ({ ...previous, skipped: previous.skipped.filter((one) => one !== step) })), []);

  return { started: state.started || emptyAccount, skipped: state.skipped, skip, restore };
}
