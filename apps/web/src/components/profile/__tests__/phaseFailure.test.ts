import { describe, expect, it } from 'vitest';
import type { ApiFailure } from '../../../lib/apiErrors';
import { describeFailure } from '../failureMessage';
import { phaseFailureFeedback } from '../phaseFailure';

const invalid = (field: string): ApiFailure => ({ kind: 'validation', message: 'not valid', issues: [{ path: field, message: 'bad' }] }) as ApiFailure;

describe('phaseFailureFeedback', () => {
  it('puts a problem the server pinned to a field under that field, with no sentence of its own', () => {
    const feedback = phaseFailureFeedback(invalid('startDate'), []);
    expect(Object.keys(feedback.fieldErrors)).toEqual(['startDate']);
    expect(feedback.message).toBeNull();
  });

  it('says it in a sentence when no field of the form explains it', () => {
    for (const failure of [invalid('nothingOnTheForm'), { kind: 'unknown', message: 'Something odd' } as ApiFailure]) {
      expect(phaseFailureFeedback(failure, [])).toEqual({ fieldErrors: {}, message: describeFailure(failure, []) });
    }
  });
});
