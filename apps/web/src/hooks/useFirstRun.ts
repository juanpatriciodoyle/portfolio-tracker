import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { loadDraft, saveDraft } from '../lib/stepDraft';
import { draftStorage } from './useStepDraft';

const KEY = 'first-steps';
const firstRunSchema = z.object({ started: z.boolean(), monthSkipped: z.boolean() });
type FirstRun = z.infer<typeof firstRunSchema>;

/**
 * The first run of a new account, for this session: whether it began with an empty account, and whether the questions
 * about the month were put off. Kept with the drafts, so a refresh remembers and signing out forgets. None of it
 * reaches the server.
 */
export function useFirstRun(emptyAccount: boolean) {
  const [state, setState] = useState<FirstRun>(() => {
    const storage = draftStorage();
    return (storage && loadDraft(storage, KEY, firstRunSchema)?.values) ?? { started: false, monthSkipped: false };
  });
  // It begins the first time the account is seen empty, and lasts the rest of the session.
  if (emptyAccount && !state.started) setState({ ...state, started: true });

  useEffect(() => {
    const storage = draftStorage();
    if (storage && state.started) saveDraft(storage, KEY, { step: 0, values: state });
  }, [state]);

  const skipMonth = useCallback(() => setState((previous) => ({ ...previous, monthSkipped: true })), []);
  const restoreMonth = useCallback(() => setState((previous) => ({ ...previous, monthSkipped: false })), []);

  return { started: state.started || emptyAccount, monthSkipped: state.monthSkipped, skipMonth, restoreMonth };
}
