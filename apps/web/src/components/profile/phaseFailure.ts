import type { LivingPhaseDto } from '../../contracts';
import type { ApiFailure } from '../../lib/apiErrors';
import { describeFailure, issuesByField } from './failureMessage';
import { formFieldFor, type PhaseFieldErrors } from './phaseForm';

export interface PhaseFailureFeedback {
  /** Problems the server pinned to a field of the form. */
  fieldErrors: PhaseFieldErrors;
  /** A sentence for everything else, such as dates that overlap another phase; null when fields explain it. */
  message: string | null;
}

/** Splits a failed save into what belongs under a field and what needs a sentence of its own. */
export function phaseFailureFeedback(failure: ApiFailure, phases: readonly LivingPhaseDto[]): PhaseFailureFeedback {
  const fieldErrors: PhaseFieldErrors = {};
  for (const [field, message] of Object.entries(issuesByField(failure))) {
    const formField = formFieldFor(field);
    if (formField !== null) fieldErrors[formField] = message;
  }
  return Object.keys(fieldErrors).length > 0 ? { fieldErrors, message: null } : { fieldErrors: {}, message: describeFailure(failure, phases) };
}
