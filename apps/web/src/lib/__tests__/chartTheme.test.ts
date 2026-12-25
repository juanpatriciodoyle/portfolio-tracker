import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHART_THEME_TOKENS, FONT_TOKEN, readChartFont, readChartTheme } from '../chartTheme';

const styles = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
const page = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');

const reader = (values: Record<string, string>) => ({ getPropertyValue: (name: string) => values[name] ?? '' });

describe('readChartTheme', () => {
  it('reads every colour from its CSS variable, without the whitespace CSS leaves around it', () => {
    const everything = Object.fromEntries(Object.values(CHART_THEME_TOKENS).map((token) => [token, `  ${token}-value `]));
    const theme = readChartTheme(reader(everything));

    for (const [key, token] of Object.entries(CHART_THEME_TOKENS)) {
      expect(theme[key as keyof typeof theme]).toBe(`${token}-value`);
    }
  });

  it('falls back to the text colour for a variable that is not defined, so a line is never invisible', () => {
    const theme = readChartTheme(reader({}));
    expect(new Set(Object.values(theme))).toEqual(new Set(['currentColor']));
  });
});

describe('the chart tokens', () => {
  it.each(Object.values(CHART_THEME_TOKENS))('%s is defined in the stylesheet', (token) => {
    expect(styles).toMatch(new RegExp(`^\\s*${token}\\s*:`, 'm'));
  });
});

describe('the typeface', () => {
  it('is Jost, from one token, with the system faces behind it', () => {
    expect(styles).toMatch(/--font-sans:\s*'Jost', system-ui, sans-serif;/);
    expect(styles).toMatch(/font-family:\s*var\(--font-sans\)/);
    expect(page).toMatch(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/css2\?family=Jost:/);
    // Never `@import`: WebKit applies none of a stylesheet until its imports arrive, and the chart reads its colours from it
    expect(styles).not.toMatch(/@import/);
    expect(styles).not.toMatch(/\bInter\b/);
  });

  it('has its small letters raised, in text and in controls, so that 13px does not read as 11px', () => {
    expect(styles).toMatch(/--font-x-height:\s*0\.572;/);
    expect(styles).toMatch(/:root[\s\S]*?font-size-adjust:\s*var\(--font-x-height\)/);
    expect(styles).toMatch(/input, select, button, textarea\s*\{[^}]*font-size-adjust:\s*inherit/);
    expect(styles).toMatch(/\.hero__amount,[^{]*\{\s*font-size-adjust:\s*var\(--font-x-height-large\)/);
  });

  it('is what the chart writes its axes in', () => {
    expect(readChartFont(reader({ [FONT_TOKEN]: " 'Jost', system-ui, sans-serif " }))).toBe("16px 'Jost', system-ui, sans-serif");
    expect(readChartFont(reader({}))).toBe('16px system-ui, sans-serif');
  });
});

