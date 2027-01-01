import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import AllocationBreakdown from '../AllocationBreakdown';

const shares = [
  { name: 'Technology', amount: 120000, percentage: 60 },
  { name: 'Financials', amount: 80000, percentage: 40 },
];

describe('the allocation ring under the pointer', () => {
  it('lifts the slice pointed at, dims the rest, and rests again on leaving', () => {
    render(
      <AllocationBreakdown
        breakdowns={{ sectors: shares, regions: shares, assetClasses: shares }}
        concentration={[]}
        sectorShares={[]}
        positions={[]}
        cashBalance={0}
        netWorth={200000}
        currency="EUR"
      />,
    );
    fireEvent.click(screen.getByRole('button', { expanded: false }));
    const hits = document.querySelectorAll('.dashboard-allocation__donut-hit');
    const slices = () => [...hits[0].closest('.dashboard-allocation__donut-turn')!.querySelectorAll('.dashboard-allocation__donut-slice')].map((slice) => slice.getAttribute('data-state'));
    expect(slices()).toEqual(['rest', 'rest']);
    fireEvent.mouseEnter(hits[1]);
    expect(slices()).toEqual(['dimmed', 'lifted']);
    fireEvent.mouseLeave(hits[1]);
    expect(slices()).toEqual(['rest', 'rest']);
  });
});
