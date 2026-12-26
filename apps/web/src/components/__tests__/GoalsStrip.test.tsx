import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import type { SecondSalaryResponse, TimelineEntryDto } from '../../contracts';
import type { HomeGoals } from '../../hooks/useHomeGoals';
import GoalsStrip from '../GoalsStrip';

vi.mock('../../lib/prefersReducedMotion', () => ({ prefersReducedMotion: () => true }));

const phase = { currency: 'EUR', monthlyIncomeMinor: 320000, savingsCapacityMinor: 221500 } as TimelineEntryDto;
const fills = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('.goal-card__fill')].map((fill) => fill.style.transform);
const secondSalary = {
  currency: 'EUR',
  capitalMinor: 46_000_000,
  annualYield: 0.06,
  secondSalaryMinor: 230000,
  reachedMilestone: 3,
  gap: null,
  milestones: [{ id: 3, kind: 'LIVING_COST', monthlyCostMinor: 230000, capitalNeededMinor: 46_000_000, reached: true, progress: 1 }],
  target: null,
} as unknown as SecondSalaryResponse;

const goals = (overrides: Partial<HomeGoals> = {}): HomeGoals => ({ ready: true, home: 'ready', phase, secondSalary, answers: [1, 1], ...overrides });

describe('GoalsStrip', () => {
  it('shows what you keep and what the portfolio could pay, each a figure with its bar, and nothing about goals', () => {
    const { container } = render(<GoalsStrip goals={goals()} onOpenProfile={() => undefined} />);
    const section = screen.getByRole('region', { name: 'Your month' });
    expect(section).toHaveTextContent('€2,215 a month');
    expect(section).toHaveTextContent('69% of your income, after fixed costs');
    expect(section).toHaveTextContent('€2,300 a month at 6% a year');
    expect(section).toHaveTextContent('100% of your monthly living costs');
    expect(section).not.toHaveTextContent(/goal/i);
    expect(fills(container)).toEqual([`translateX(${(221500 / 320000) * 100 - 100}%)`, 'translateX(0%)']);
  });

  it('explains the monthly amount from a "?" beside it, and has none once the amount is said above', () => {
    const tip = { name: 'About What your portfolio could pay' };
    const { unmount } = render(<GoalsStrip goals={goals()} onOpenProfile={() => undefined} />);
    fireEvent.focus(screen.getByRole('img', tip));
    expect(screen.getByRole('tooltip')).toHaveTextContent('€460,000 × 6% ÷ 12 = €2,300.');
    unmount();

    render(<GoalsStrip goals={goals()} onOpenProfile={() => undefined} amountAbove />);
    expect(screen.queryByRole('img', tip)).not.toBeInTheDocument();
  });

  it('draws nothing until it is ready', () => {
    const { container } = render(<GoalsStrip goals={goals({ ready: false })} onOpenProfile={() => undefined} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('opens the profile from the link', () => {
    const open = vi.fn();
    render(<GoalsStrip goals={goals()} onOpenProfile={open} />);
    fireEvent.click(screen.getByRole('button', { name: 'More in your profile' }));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('is one quiet prompt, with no figure, when there is no home or no income', () => {
    const open = vi.fn();
    render(<GoalsStrip goals={goals({ phase: null })} onOpenProfile={open} />);
    expect(screen.getByText('Add where you live and what you earn to see what your portfolio could cover.')).toBeInTheDocument();
    expect(screen.queryByText(/€/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tell us about yourself' }));
    expect(open).toHaveBeenCalledTimes(1);
  });
});
