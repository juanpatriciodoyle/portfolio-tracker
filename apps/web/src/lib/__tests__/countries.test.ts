import { describe, expect, it } from 'vitest';
import { COUNTRY_CODES } from '../../data/countries';
import { countryName, flagEmoji } from '../countries';
import { currencyOptions } from '../currencies';
import { barScale, barSlide, barWidthPercent } from '../scale';

describe('country list', () => {
  it('holds the 249 ISO codes exactly once each', () => {
    expect(COUNTRY_CODES).toHaveLength(249);
    expect(new Set(COUNTRY_CODES).size).toBe(249);
  });

  it('knows a name for every code, which catches typos in the list', () => {
    for (const code of COUNTRY_CODES) {
      expect(countryName(code, 'en')).not.toBe(code);
    }
  });

  it('names countries in the requested language and falls back to the code', () => {
    expect(countryName('ES', 'en')).toBe('Spain');
    expect(countryName('ES', 'es')).toBe('España');
    expect(countryName('??', 'en')).toBe('??');
  });

  it('turns a code into a flag', () => {
    expect(flagEmoji('ES')).toBe('🇪🇸');
    expect(flagEmoji('es')).toBe('');
  });
});

describe('currency options', () => {
  it('puts the common currencies first and labels them with their names', () => {
    const options = currencyOptions('en');

    expect(options.slice(0, 3).map((option) => option.code)).toEqual(['EUR', 'USD', 'GBP']);
    expect(options[0].label).toBe('EUR · Euro');
    expect(options.find((option) => option.code === 'ARS')?.label).toBe('ARS · Argentine Peso');
  });

  it('lists each currency once', () => {
    const codes = currencyOptions('en').map((option) => option.code);

    expect(new Set(codes).size).toBe(codes.length);
  });
});

describe('barWidthPercent', () => {
  it('scales against the largest value', () => {
    expect(barWidthPercent(50, 100)).toBe(50);
    expect(barWidthPercent(100, 100)).toBe(100);
  });

  it('never goes negative, past full, or divides by zero', () => {
    expect(barWidthPercent(-5, 100)).toBe(0);
    expect(barWidthPercent(0, 100)).toBe(0);
    expect(barWidthPercent(5, 0)).toBe(0);
    expect(barWidthPercent(150, 100)).toBe(100);
  });
});

describe('bar fill transforms', () => {
  it('slides a full-width fill left until only the share shows', () => {
    expect(barSlide(100)).toBe('translateX(0%)');
    expect(barSlide(53.125)).toBe('translateX(-46.875%)');
    expect(barSlide(0)).toBe('translateX(-100%)');
  });

  it('scales a fill to the share of its track', () => {
    expect(barScale(100)).toBe('scaleX(1)');
    expect(barScale(25)).toBe('scaleX(0.25)');
    expect(barScale(0)).toBe('scaleX(0)');
  });

  it('keeps a bad share inside the track', () => {
    expect(barSlide(-5)).toBe('translateX(-100%)');
    expect(barSlide(Number.NaN)).toBe('translateX(-100%)');
    expect(barSlide(150)).toBe('translateX(0%)');
    expect(barScale(-5)).toBe('scaleX(0)');
    expect(barScale(150)).toBe('scaleX(1)');
  });
});
