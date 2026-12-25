import { useCallback, useEffect, useMemo, useState } from 'react';
import { extractionResponse, type ExtractionResponse } from '../contracts';
import { apiUpload } from '../lib/apiClient';
import { attempt, type ApiFailure } from '../lib/apiErrors';
import { checkDocument } from '../lib/documentChecks';

export type ExtractionStatus = 'reading' | 'ready' | 'failed';

interface ExtractionState {
  status: ExtractionStatus;
  result: ExtractionResponse | null;
  failure: ApiFailure | null;
}

const READING: ExtractionState = { status: 'reading', result: null, failure: null };

/**
 * Sends a bill's PDF to be read and returns what could be found. The file is checked here first, so an
 * obviously wrong file never leaves the browser; the request is dropped if the review is closed meanwhile.
 */
export function useDocumentExtraction(file: File, phaseId: string | undefined) {
  const [attemptNumber, setAttemptNumber] = useState(0);
  /** What is being asked for: a new one for another file, another home or another try. */
  const request = useMemo(() => ({ file, phaseId, attemptNumber }), [file, phaseId, attemptNumber]);
  const [answer, setAnswer] = useState<{ request: typeof request; state: ExtractionState } | null>(null);
  const refused = checkDocument(file);

  useEffect(() => {
    if (checkDocument(request.file)) return;

    const controller = new AbortController();
    const query = request.phaseId ? `?phaseId=${encodeURIComponent(request.phaseId)}` : '';
    void (async () => {
      const outcome = await attempt(() =>
        apiUpload(`/api/documents/extract${query}`, request.file, 'application/pdf', extractionResponse, { signal: controller.signal })
      );
      if (controller.signal.aborted) return;
      setAnswer({
        request,
        state: outcome.ok ? { status: 'ready', result: outcome.value, failure: null } : { status: 'failed', result: null, failure: outcome.failure },
      });
    })();
    return () => controller.abort();
  }, [request]);

  const state: ExtractionState = refused
    ? { status: 'failed', result: null, failure: { kind: 'document', code: refused, message: refused } }
    : answer?.request === request
      ? answer.state
      : READING;

  const retry = useCallback(() => setAttemptNumber((count) => count + 1), []);
  return { ...state, retry };
}
