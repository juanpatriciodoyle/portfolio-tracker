import { useState } from 'react';
import { apiCommand } from '../lib/apiClient';
import { useSubmitOnce } from './useSubmitOnce';

/** Erases the signed-in account. `onDeleted` runs only once the server says it is gone. */
export function useDeleteAccount(onDeleted: () => void) {
  const [failed, setFailed] = useState(false);
  const { run, pending } = useSubmitOnce();

  const remove = () =>
    run(async () => {
      setFailed(false);
      try {
        await apiCommand('/api/account', { method: 'DELETE' });
        onDeleted();
      } catch {
        setFailed(true);
      }
    });

  return { remove, pending, failed, reset: () => setFailed(false) };
}
