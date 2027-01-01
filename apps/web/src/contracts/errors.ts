// GENERATED FILE: do not edit. Source of truth: apps/api/src/contracts. Run `npm run contracts:sync` at the repo root.
import { z } from 'zod';

/** Every error body is `{ error }`; a machine-readable `code` is added when the UI can act on it. */
export const apiErrorResponse = z.object({
  error: z.string(),
  code: z.string().optional(),
});
export type ApiErrorResponse = z.infer<typeof apiErrorResponse>;

/** 400: the request body or query did not match its contract. Never echoes the offending values. */
export const validationErrorResponse = apiErrorResponse.extend({
  issues: z.array(z.object({ path: z.string(), message: z.string() })),
});
export type ValidationErrorResponse = z.infer<typeof validationErrorResponse>;

/** 409: the dates overlap another living phase of the same user. */
export const phaseOverlapErrorResponse = apiErrorResponse.extend({
  conflictingPhaseIds: z.array(z.string()),
});
export type PhaseOverlapErrorResponse = z.infer<typeof phaseOverlapErrorResponse>;

/** 409 with this code: the account already holds as many transactions, bills or homes as one account can. */
export const ACCOUNT_LIMIT_REACHED = 'ACCOUNT_LIMIT_REACHED';

/** 500: what the person sees when the server failed in a way it cannot explain. Says what happened and what to do. */
export const INTERNAL_ERROR_MESSAGE =
  'Something went wrong on our side, and your change was not saved. Try again in a moment. If it keeps happening, reload the page.';

/** 400: the request did not match its contract; the `issues` say which fields. */
export const INVALID_REQUEST_MESSAGE = 'Some of the information sent is missing or not valid. Check the fields and try again.';
