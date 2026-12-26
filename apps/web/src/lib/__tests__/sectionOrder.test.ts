import { describe, expect, it } from 'vitest';
import { defaultOrder, moveSection, orderSections, placeShown } from '../sectionOrder';

describe('the order of Home’s sections', () => {
  it('puts the month above the chart only when it comes first for the person', () => {
    expect(defaultOrder(false)).toEqual(['CHART', 'MONTH', 'HOLDINGS', 'CASH', 'HISTORY']);
    expect(defaultOrder(true)).toEqual(['MONTH', 'CHART', 'HOLDINGS', 'CASH', 'HISTORY']);
  });

  it('keeps the person’s own order, and places what they never moved where it usually goes', () => {
    const usual = defaultOrder(false);

    expect(orderSections(null, usual)).toEqual(usual);
    expect(orderSections(['HISTORY', 'CHART', 'MONTH', 'HOLDINGS', 'CASH'], usual)).toEqual(['HISTORY', 'CHART', 'MONTH', 'HOLDINGS', 'CASH']);
    // Cash follows holdings, as usual; the month follows the chart.
    expect(orderSections(['HISTORY', 'HOLDINGS', 'CHART'], usual)).toEqual(['HISTORY', 'HOLDINGS', 'CASH', 'CHART', 'MONTH']);
    // Nothing usually comes before the chart: it goes to the top.
    expect(orderSections(['HOLDINGS'], usual)).toEqual(['CHART', 'MONTH', 'HOLDINGS', 'CASH', 'HISTORY']);
  });

  it('writes the order on screen into the same places, leaving a section not on screen where it was', () => {
    expect(placeShown(['CHART', 'MONTH', 'HOLDINGS', 'CASH'], ['CASH', 'CHART', 'HOLDINGS'])).toEqual(['CASH', 'MONTH', 'CHART', 'HOLDINGS']);
  });

  it.each([
    ['up', ['HOLDINGS', 'CHART', 'CASH']],
    ['down', ['CHART', 'CASH', 'HOLDINGS']],
    ['first', ['HOLDINGS', 'CHART', 'CASH']],
    ['last', ['CHART', 'CASH', 'HOLDINGS']],
  ] as const)('moves a section %s', (move, expected) => {
    expect(moveSection(['CHART', 'HOLDINGS', 'CASH'], 'HOLDINGS', move)).toEqual(expected);
  });

  it('goes no further than either end, and ignores a section that is not there', () => {
    expect(moveSection(['CHART', 'CASH'], 'CHART', 'up')).toEqual(['CHART', 'CASH']);
    expect(moveSection(['CHART', 'CASH'], 'CASH', 'down')).toEqual(['CHART', 'CASH']);
    expect(moveSection(['CHART', 'CASH'], 'MONTH', 'first')).toEqual(['CHART', 'CASH']);
  });
});
