import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * The production build keeps only the prefixed line when `-webkit-backdrop-filter` is written after the standard one, and
 * Chrome ignores the prefixed line: the page behind a dialog then stays sharp, only in production.
 */
const STYLESHEETS = ['index.css', 'components/wizard/dialog.css', 'components/profile/profile.css'];

describe('blur behind dialogs and bars', () => {
  it.each(STYLESHEETS)('%s writes the prefixed line first', (file) => {
    const css = readFileSync(join(__dirname, '..', file), 'utf8');
    expect(css).not.toMatch(/(?<!-webkit-)backdrop-filter:[^;]+;\s*(\/\*[^*]*\*\/\s*)?-webkit-backdrop-filter:/);
  });
});
