import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { SecondSalaryResponse, TimelineEntryDto } from '../../../contracts';
import ProfileSummary from '../ProfileSummary';

const entry = { city: 'Madrid', name: 'Madrid', currency: 'EUR', monthlyIncomeMinor: 340000, savingsCapacityMinor: 221900, savingsRate: 0.65 } as TimelineEntryDto;
const salary = { currency: 'EUR', capitalMinor: 49_000_000, secondSalaryMinor: 246200 } as SecondSalaryResponse;
const figures = () => [...document.querySelectorAll('.profile-summary dl > div')].map((figure) => figure.textContent);

describe('ProfileSummary', () => {
  it('says what is left, what share that is, and what the portfolio could pay', () => {
    render(<ProfileSummary entry={entry} secondSalary={salary} />);

    expect(screen.getByLabelText('Your month')).toBeInTheDocument();
    expect(screen.getByText('Now, in Madrid')).toBeInTheDocument();
    // The portfolio is not about that home, so it stands outside the group.
    expect(screen.getByLabelText('Your month')).not.toHaveTextContent('Your portfolio could pay');
    expect(figures()).toEqual(['Left each month€2,219', 'Of your income, kept65%', 'Your portfolio could pay, a month€2,462']);
  });

  it('starts with what the portfolio could pay when that comes first for the person', () => {
    render(<ProfileSummary entry={entry} secondSalary={salary} paysFirst />);

    expect(figures()).toEqual(['Your portfolio could pay, a month€2,462', 'Left each month€2,219', 'Of your income, kept65%']);
  });

  it('says plainly what is short, with no share kept', () => {
    render(<ProfileSummary entry={{ ...entry, savingsCapacityMinor: -40000, savingsRate: -0.12 }} secondSalary={null} />);

    expect(figures()).toEqual(['Short each month€400']);
  });

  it('is not there without a home lived in today, or without an income', () => {
    const { container, rerender } = render(<ProfileSummary entry={undefined} secondSalary={salary} />);
    expect(container).toBeEmptyDOMElement();

    rerender(<ProfileSummary entry={{ ...entry, monthlyIncomeMinor: 0 }} secondSalary={salary} />);
    expect(container).toBeEmptyDOMElement();
  });
});
