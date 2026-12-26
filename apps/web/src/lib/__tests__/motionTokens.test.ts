import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spring } from 'motion';
import { describe, expect, it } from 'vitest';
import { MARK, MOVE, ROLL } from '../motionTokens';

const css = readFileSync(join(__dirname, '..', '..', 'index.css'), 'utf8');

describe('motion tokens', () => {
  it('are springs, and digits never pass their value', () => {
    for (const token of [MOVE, MARK, ROLL]) expect(token.type).toBe('spring');
    // Rows and marks may bounce; a digit going past would show a number that is not the figure.
    expect(ROLL.bounce).toBe(0);
  });

  it("the stylesheet's --spring-move is MOVE's curve", () => {
    const written = /--spring-move:\s*([^;]+);/.exec(css)?.[1];
    // Motion writes the same spring as "650ms linear(...)"; the stylesheet keeps it in seconds.
    const curve = spring(MOVE.visualDuration, MOVE.bounce).toString().replace(/^(\d+)ms/, (_, ms: string) => `${Number(ms) / 1000}s`);

    expect(written).toBe(curve);
  });
});
