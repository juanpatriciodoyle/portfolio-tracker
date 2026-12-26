import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TransactionForm from '../TransactionForm';

vi.mock('../../lib/authorizedFetch', () => ({ authorizedFetch: vi.fn(), readAuthToken: vi.fn() }));

const field = () => screen.getByLabelText('Transaction date');
const showPicker = vi.fn();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  // Half past midnight where the person is: the day is already the 5th, whatever it still is elsewhere.
  vi.setSystemTime(new Date(2026, 0, 5, 0, 30));
  showPicker.mockReset();
  Object.defineProperty(HTMLInputElement.prototype, 'showPicker', { value: showPicker, configurable: true });
});

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(HTMLInputElement.prototype, 'showPicker');
});

describe('TransactionForm: the date', () => {
  it('starts on the person’s own day and reads "Today"', () => {
    render(<TransactionForm />);

    expect(field()).toHaveValue('2026-01-05');
    expect(screen.getByText('Today')).toBeInTheDocument();
    expect(field()).toHaveAccessibleDescription('Today');
  });

  it('shows the date itself on any other day, and "Today" again on coming back', () => {
    render(<TransactionForm />);

    fireEvent.change(field(), { target: { value: '2026-01-02' } });
    expect(screen.queryByText('Today')).not.toBeInTheDocument();
    expect(field()).not.toHaveAccessibleDescription();

    fireEvent.change(field(), { target: { value: '2026-01-05' } });
    expect(screen.getByText('Today')).toBeInTheDocument();
  });

  it('opens the calendar on a click on "Today", and leaves a shown date to be edited in place', () => {
    render(<TransactionForm />);

    fireEvent.click(field());
    expect(showPicker).toHaveBeenCalledTimes(1);

    fireEvent.change(field(), { target: { value: '2026-01-02' } });
    fireEvent.click(field());
    expect(showPicker).toHaveBeenCalledTimes(1);
  });

  it('still works where the browser refuses to open the calendar', () => {
    showPicker.mockImplementation(() => {
      throw new DOMException('not allowed', 'NotAllowedError');
    });
    render(<TransactionForm />);

    expect(() => fireEvent.click(field())).not.toThrow();
  });

  it('keeps the date of a correction, which reads "Today" only if it is today’s', () => {
    const deposit = { id: 't2', type: 'DEPOSIT' as const, symbol: 'CASH', quantity: 1, amount: 500, fee: 0, currency: 'EUR', date: '2026-01-03T00:00:00.000Z' };
    render(<TransactionForm editing={deposit} />);

    expect(field()).toHaveValue('2026-01-03');
    expect(screen.queryByText('Today')).not.toBeInTheDocument();
  });
});
