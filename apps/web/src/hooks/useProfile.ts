import { useCallback, useEffect, useState } from 'react';
import { profileResponse, type HomeSection, type ProfileData } from '../contracts';
import { apiCommand, apiRequest } from '../lib/apiClient';
import { attempt, statusFromFailure, type LoadStatus, type MutationResult } from '../lib/apiErrors';

interface ProfileState {
  status: LoadStatus;
  message: string | null;
  /** The person's details, exactly as the details form saves them. */
  profile: ProfileData | null;
  /** The order the person gave Home's sections; null: never moved; undefined until the profile has been read. */
  homeOrder: HomeSection[] | null | undefined;
  /** How many reads have come back, whatever they said. */
  answers: number;
}

const PROFILE_PATH = '/api/profile';

/** The signed-in person's profile (stored encrypted on the server). Reads again each time `enabled` turns on. */
export function useProfile(enabled = true) {
  const [state, setState] = useState<ProfileState>({ status: 'loading', message: null, profile: null, homeOrder: undefined, answers: 0 });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void (async () => {
      const result = await attempt(() => apiRequest(PROFILE_PATH, profileResponse));
      if (cancelled) return;
      setState((previous) => {
        const answers = previous.answers + 1;
        if (!result.ok) return { ...previous, status: statusFromFailure(result.failure), message: result.failure.message, answers };
        // The order is saved on its own: kept apart, so the details are never sent back with it.
        const { homeOrder = null, ...profile } = result.value;
        return { status: 'ready', message: null, profile, homeOrder, answers };
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, reloadKey]);

  const reload = useCallback(() => {
    setState((previous) => (previous.status === 'ready' ? previous : { ...previous, status: 'loading', message: null }));
    setReloadKey((key) => key + 1);
  }, []);

  /** A save that found the session gone or the encryption missing says so for the whole profile. */
  const noticeFailure = useCallback((result: MutationResult) => {
    if (result.ok || (result.failure.kind !== 'signed-out' && result.failure.kind !== 'encryption-unavailable')) return;
    const failure = result.failure;
    setState((previous) => ({ ...previous, status: statusFromFailure(failure), message: failure.message }));
  }, []);

  const save = useCallback(
    async (data: ProfileData): Promise<MutationResult> => {
      const result = await attempt(() => apiCommand(PROFILE_PATH, { method: 'PUT', body: data }));
      if (result.ok) setState((previous) => ({ ...previous, status: 'ready', message: null, profile: data }));
      else noticeFailure(result);
      return result;
    },
    [noticeFailure]
  );

  /** Saves the order of Home's sections. */
  const saveOrder = useCallback(
    async (order: HomeSection[]): Promise<MutationResult> => {
      const result = await attempt(() => apiCommand(`${PROFILE_PATH}/home-order`, { method: 'PUT', body: { order } }));
      if (result.ok) setState((previous) => ({ ...previous, homeOrder: order }));
      else noticeFailure(result);
      return result;
    },
    [noticeFailure]
  );

  return { ...state, reload, save, saveOrder };
}
