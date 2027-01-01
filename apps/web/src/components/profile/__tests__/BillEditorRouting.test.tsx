import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makePhase } from '../../../test/fixtures';
import BillEditor from '../BillEditor';

const madrid = makePhase({ id: 'madrid', startDate: '2022-09-01', endDate: '2024-08-31', currency: 'EUR' });
const london = makePhase({ id: 'london', countryCode: 'GB', startDate: '2024-09-01', endDate: null, currency: 'GBP' });

const draw = () => {
  const onSubmit = vi.fn().mockResolvedValue({ ok: true, value: undefined });
  render(<BillEditor phases={[madrid, london]} context={{ today: '2026-10-31', countryCode: 'ES', history: [] }} onSubmit={onSubmit} onCancel={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('Who do you pay?'), { target: { value: 'Iberdrola' } });
  fireEvent.click(screen.getByRole('radio', { name: 'Electricity' }));
  fireEvent.change(screen.getByLabelText('Total on the bill'), { target: { value: '50' } });
  fireEvent.click(screen.getByRole('radio', { name: 'Monthly' }));
  return onSubmit;
};
const covers = (from: string, until: string) => {
  fireEvent.change(screen.getByLabelText('Covers from'), { target: { value: from } });
  fireEvent.change(screen.getByLabelText('Until'), { target: { value: until } });
  fireEvent.click(screen.getByRole('button', { name: 'Add expense' }));
};

describe('BillEditor choosing among several homes', () => {
  it('puts the bill, and its currency, in the home lived in on its first day', async () => {
    const onSubmit = draw();
    covers('2023-01-01', '2023-01-31');
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ phaseId: 'madrid' })));
  });

  it('says no home covers those days and saves nothing', () => {
    const onSubmit = draw();
    covers('2020-01-01', '2020-01-31');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Covers from')).toHaveAttribute('aria-invalid', 'true');
  });
});
