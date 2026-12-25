import { describe, expect, it } from 'vitest';
import { MAX_STAGGER_STEP, staggerStyle } from '../stagger';

describe('staggerStyle', () => {
  it('hands the stylesheet the step', () => {
    expect(staggerStyle(0)).toEqual({ '--i': 0 });
    expect(staggerStyle(3)).toEqual({ '--i': 3 });
  });

  it('stops counting, so a long list does not keep arriving', () => {
    expect(staggerStyle(40)).toEqual({ '--i': MAX_STAGGER_STEP });
  });
});
