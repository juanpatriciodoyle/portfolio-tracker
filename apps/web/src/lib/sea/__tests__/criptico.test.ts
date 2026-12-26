import { describe, expect, it } from 'vitest';
import { cripticoDay, foldLetters, type Criptico } from '../../../contracts/criptico';
import { boxes, heldFor, helpShown, isRight, keeping, lettersOf, NOTHING_KEPT, readKept, solving, unsolved, wordsOf } from '../criptico';

/** An invented clue: no site's clue is ever written down here. */
const clue: Criptico = {
  id: 'criptico.ar:2026-12-26',
  day: '2026-12-26',
  parts: [
    { text: 'Ave ', role: 'def' },
    { text: 'revuelta', role: 'ind' },
    { text: ' en la cama', role: '' },
  ],
  answer: 'ÑANDU ROJO',
  explanation: null,
  author: null,
  site: { name: 'criptico.ar', url: 'https://criptico.ar/' },
};

describe('the letters of a críptico', () => {
  it('drops accents and keeps the Ñ', () => {
    expect(foldLetters('Ñandú, ¿qué?')).toBe('ÑANDU, ¿QUE?');
    expect(lettersOf(' el ñandú ')).toBe('ELÑANDU');
    expect(wordsOf(clue.answer)).toEqual([5, 4]);
  });

  it('fills the given letters first, then what is typed, and knows when it is right', () => {
    expect(boxes('ÑANDU ROJO', 2, 'ndú').join('|')).toBe('Ñ|A|N|D|U||||');
    expect(isRight('ÑANDU ROJO', boxes('ÑANDU ROJO', 2, 'ndurojo'))).toBe(true);
    expect(isRight('ÑANDU ROJO', boxes('ÑANDU ROJO', 0, 'nandurojo'))).toBe(false);
    expect(boxes('SOL', 0, 'solazo').join('')).toBe('SOL');
  });

  it('helps with the definition, then the indicator, then a letter at a time', () => {
    expect(helpShown(clue, 0)).toEqual({ roles: [], letters: 0 });
    expect(helpShown(clue, 1)).toEqual({ roles: ['def'], letters: 0 });
    expect(helpShown(clue, 2)).toEqual({ roles: ['def', 'ind'], letters: 0 });
    expect(helpShown(clue, 4)).toEqual({ roles: ['def', 'ind'], letters: 2 });
    expect(helpShown(clue, 99).letters).toBe(9);
    // With nothing to point out as the indicator, letters come sooner.
    const plain = { ...clue, parts: [clue.parts[0]!, clue.parts[2]!] };
    expect(helpShown(plain, 2)).toEqual({ roles: ['def'], letters: 1 });
  });
});

describe('the clue being worked on', () => {
  const kept = keeping(NOTHING_KEPT, clue, '2026-12-26');

  it('stays all day until solved, and then is not given again', () => {
    expect(heldFor(kept, '2026-12-26')).toEqual(clue);
    expect(heldFor(kept, '2026-12-27')).toBeNull();
    // Still there to fall back on, should the new day bring no answer.
    expect(unsolved(kept)).toEqual(clue);
    const solved = solving(kept, clue.id);
    expect(heldFor(solved, '2026-12-26')).toBeNull();
    expect(unsolved(solved)).toBeNull();
    expect(solved.solved).toEqual([clue.id]);
  });

  it('remembers only the latest thirty solved', () => {
    let many = NOTHING_KEPT;
    for (let i = 0; i < 40; i += 1) many = solving(many, `criptico.ar:${i}`);
    expect(many.solved).toHaveLength(30);
    expect(many.solved.at(-1)).toBe('criptico.ar:39');
  });

  it('takes nothing on trust from the browser’s storage', () => {
    for (const raw of [null, '', '{', '7', 'null', '{"clue":{"id":"x"},"day":"","solved":[]}', JSON.stringify({ ...kept, solved: 'all' })]) expect(readKept(raw)).toEqual(NOTHING_KEPT);
    expect(readKept(JSON.stringify(kept))).toEqual(kept);
    expect(readKept(JSON.stringify({ ...kept, clue: { ...clue, site: { name: 'x', url: 'javascript:alert(1)' } } }))).toEqual(NOTHING_KEPT);
  });

  it('counts days in Buenos Aires', () => {
    expect(cripticoDay(new Date('2026-12-26T02:00:00Z'))).toBe('2026-12-25');
    expect(cripticoDay(new Date('2026-12-26T03:00:00Z'))).toBe('2026-12-26');
  });
});
