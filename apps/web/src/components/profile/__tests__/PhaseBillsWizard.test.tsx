import '@testing-library/jest-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeEntry, makePhase } from '../../../test/fixtures';
import type { BillingView } from '../billingView';
import PhaseBills from '../PhaseBills';

// The wizard itself is tested on its own: here it hands back what PhaseBills gave it.
const wizard = vi.hoisted(() => ({ props: null as null | import('react').ComponentProps<typeof import('../ExpenseWizard').default> }));
vi.mock('../ExpenseWizard', () => ({
  default: (props: NonNullable<typeof wizard.props>) => {
    wizard.props = props;
    return <p>wizard</p>;
  },
}));

const draw = (onAdd: BillingView['onAdd']) => {
  const billing: BillingView = { asOf: '2026-10-31', recordsFor: () => [], history: [], onAdd, onUpdate: vi.fn(), onDelete: vi.fn() };
  const announce = vi.fn();
  render(<PhaseBills phase={makePhase()} entry={makeEntry()} billing={billing} open onClose={vi.fn()} announce={announce} />);
  fireEvent.change(screen.getByLabelText('Choose bill PDFs'), { target: { files: [new File(['x'], 'a.pdf', { type: 'application/pdf' })] } });
  return { announce };
};
const input = { phaseId: 'p1' } as Parameters<BillingView['onAdd']>[0];

describe('PhaseBills and the PDF wizard', () => {
  it('saves a bill read from a PDF and says it was logged', async () => {
    const onAdd = vi.fn().mockResolvedValue({ ok: true, value: undefined });
    const { announce } = draw(onAdd);
    await act(async () => void (await wizard.props!.onSubmitReceipt(input)));
    expect(onAdd).toHaveBeenCalledWith(input);
    expect(announce).toHaveBeenCalledWith('Bill logged');
  });

  it('announces nothing when the save fails, stores no rate from a PDF, and can be closed', async () => {
    const { announce } = draw(vi.fn().mockResolvedValue({ ok: false, failure: { kind: 'unknown', message: 'no' } }));
    await act(async () => void (await wizard.props!.onSubmitReceipt(input)));
    expect(announce).not.toHaveBeenCalled();
    await expect(wizard.props!.onSubmitRate({} as never, undefined as never)).resolves.toMatchObject({ ok: false });
    act(() => wizard.props!.onClose());
    expect(screen.queryByText('wizard')).not.toBeInTheDocument();
  });
});
