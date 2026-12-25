import type { CSSProperties } from 'react';

/** Past this step things arrive together: a long list must not keep arriving. */
export const MAX_STAGGER_STEP = 6;

/** Which step of an arrival an element takes: the stylesheet turns the step into a delay (`--motion-stagger`). */
export const staggerStyle = (step: number) => ({ '--i': Math.min(step, MAX_STAGGER_STEP) }) as CSSProperties;
