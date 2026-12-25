import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '..', 'index.css'), 'utf8');

describe('motion in the stylesheet', () => {
  it('lets a figure enter with the same transition it changes with, so a change mid-way turns it', () => {
    expect(css).toMatch(/@starting-style\s*\{\s*\.roll--enter \.roll__strip\s*\{[^}]*translateY\(0\)/);
    expect(css).not.toMatch(/@keyframes roll-in/);
  });

  it('turns the icon of something being fetched, and holds it still with less motion', () => {
    expect(css).toMatch(/\.animate-spin\s*\{[^}]*animation:\s*spin/);
    expect(css).toMatch(/@keyframes spin\s*\{[^}]*rotate/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\)\s*\{\s*\.animate-spin\s*\{\s*animation:\s*none/);
  });
});
