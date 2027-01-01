import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import FixedCostEditor from '../FixedCostEditor';

const draw = (result: unknown = { ok: true, value: undefined }) => {
  const onSubmit = vi.fn().mockResolvedValue(result);
  render(<FixedCostEditor currency="EUR" onSubmit={onSubmit} onCancel={vi.fn()} />);
  return onSubmit;
};
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Add cost' }));
const fill = (amount: string, label = '') => {
  fireEvent.click(screen.getByRole('radio', { name: 'Rent' }));
  fireEvent.change(screen.getByLabelText('Amount each time'), { target: { value: amount } });
  fireEvent.change(screen.getByLabelText('Label (optional)'), { target: { value: label } });
  save();
};
const invalid = (label: string) => screen.getByLabelText(label).getAttribute('aria-invalid');

describe('FixedCostEditor refusals', () => {
  it('asks for what is missing', () => {
    const onSubmit = draw();
    save();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(invalid('Amount each time')).toBe('true');
  });

  it('marks a label that is too long', () => {
    const onSubmit = draw();
    fill('10', 'x'.repeat(500));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(invalid('Label (optional)')).toBe('true');
    expect(invalid('Amount each time')).not.toBe('true');
  });

  it('marks an amount beyond what can be stored', () => {
    const onSubmit = draw();
    fill('99999999999');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(invalid('Amount each time')).toBe('true');
  });

  it('shows why the server did not save', async () => {
    draw({ ok: false, failure: { kind: 'not-found', message: 'gone' } });
    fill('10');
    expect(await screen.findByText('That item no longer exists. It may have been removed elsewhere.')).toBeInTheDocument();
  });
});
