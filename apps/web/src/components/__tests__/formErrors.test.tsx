import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MAX_TRANSACTION_AMOUNT } from '../../contracts';
import InflationSettingsModal from '../InflationSettingsModal';
import TransactionForm from '../TransactionForm';
import { latestDay, transactionFieldErrors } from '../transactionForm/fieldErrors';

const written = { type: 'BOUGHT' as const, quantity: '1', amount: '10', fee: '0', date: '2026-05-01', latest: '2027-01-02' };

describe('transactionFieldErrors', () => {
  it('accepts what the server accepts, and leaves empty fields to the missing hint', () => {
    expect(transactionFieldErrors(written)).toEqual({});
    expect(transactionFieldErrors({ ...written, quantity: '', amount: '0', fee: '', date: '' })).toEqual({});
    expect(transactionFieldErrors({ ...written, amount: String(MAX_TRANSACTION_AMOUNT), date: '1900-01-01' })).toEqual({});
    expect(transactionFieldErrors({ ...written, date: '2027-01-02' })).toEqual({});
  });

  it('names each field the server would refuse', () => {
    expect(transactionFieldErrors({ ...written, quantity: '0', amount: '-1', fee: '-1', date: '1899-12-31' })).toEqual({
      quantity: 'tx.err.quantity',
      amount: 'tx.err.amountNegative',
      fee: 'tx.err.feeNegative',
      date: 'tx.err.date',
    });
    expect(transactionFieldErrors({ ...written, amount: '1e11', fee: '1e11', date: '2027-01-03' })).toEqual({
      amount: 'form.amountTooLarge',
      fee: 'form.amountTooLarge',
      date: 'tx.err.date',
    });
    expect(transactionFieldErrors({ ...written, type: 'DEPOSIT', amount: '0' })).toEqual({ amount: 'tx.err.amountZero' });
  });

  it('takes tomorrow (UTC) as the latest day', () => {
    expect(latestDay(new Date('2026-12-31T23:00:00Z'))).toBe('2027-01-01');
  });
});

describe('an error belongs to its field', () => {
  it('marks the amount and points to the words', () => {
    render(<TransactionForm />);
    const amount = screen.getByLabelText('Total amount paid');
    fireEvent.change(amount, { target: { value: '-5' } });

    expect(amount).toHaveAttribute('aria-invalid', 'true');
    expect(amount).toHaveAccessibleDescription('The amount cannot be negative.');
  });

  it('keeps the country dialog open when the server refuses, and says why', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((path: string) =>
        Promise.resolve(
          path === '/api/user/config'
            ? new Response(JSON.stringify({ error: 'Check it', issues: [{ path: 'annualInflationRate', message: 'no' }] }), { status: 400 })
            : new Response(JSON.stringify({ countries: [] }), { status: 200 })
        )
      )
    );
    const onClose = vi.fn();
    const onUpdate = vi.fn();
    render(<InflationSettingsModal currentCountry="Spain" onClose={onClose} onUpdate={onUpdate} />);

    fireEvent.submit(screen.getByRole('button', { name: 'Save Settings' }).closest('form')!);

    expect(await screen.findByRole('alert')).toHaveTextContent('Check it');
    expect(screen.getByRole('spinbutton')).toHaveAttribute('aria-invalid', 'true');
    expect(onClose).not.toHaveBeenCalled();
    expect(onUpdate).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
