import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeBill, makePhase } from '../../../test/fixtures';
import BillsLedger from '../BillsLedger';

const draw = (onDelete = vi.fn()) => {
  render(
    <BillsLedger
      phase={makePhase()}
      entry={undefined}
      records={[makeBill({ id: 'b1', vendor: 'Endesa' })]}
      context={{ today: '2026-10-31', countryCode: 'ES', history: [] }}
      onUpdate={vi.fn()}
      onDelete={onDelete}
      onPickPdfs={vi.fn()}
      onClose={vi.fn()}
      announce={vi.fn()}
    />,
  );
  return onDelete;
};
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('BillsLedger: backing out', () => {
  it('keeps the bill when the person says so', () => {
    const onDelete = draw();
    press(/^Remove .* from Endesa$/);
    press('Keep');
    expect(screen.queryByText('Remove this bill?')).not.toBeInTheDocument();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('leaves a bill as it was when its correction is cancelled', () => {
    draw();
    press(/^Edit .* from Endesa$/);
    press('Cancel');
    expect(screen.queryByRole('form', { name: 'Edit bill' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Edit .* from Endesa$/ })).toBeInTheDocument();
  });

  it('says why a bill could not be removed', async () => {
    draw(vi.fn().mockResolvedValue({ ok: false, failure: { kind: 'not-found', message: 'gone' } }));
    press(/^Remove .* from Endesa$/);
    press('Remove');
    expect(await screen.findByText('That item no longer exists. It may have been removed elsewhere.')).toBeInTheDocument();
  });
});
