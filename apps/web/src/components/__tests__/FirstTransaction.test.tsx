import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import FirstTransaction from '../FirstTransaction';
import type { RecordedTransaction } from '../TransactionForm';

// The form has its own tests: here it is a stand-in that says which kind and currency it was given, and can finish.
vi.mock('../TransactionForm', () => ({
  default: ({ first, currency, onSuccess }: { first: RecordedTransaction['type']; currency: string; onSuccess: (recorded: RecordedTransaction) => void }) => (
    <button type="button" onClick={() => onSuccess({ type: first, name: 'Apple Inc.' })}>
      form {first} {currency}
    </button>
  ),
}));

const renderIt = (overrides: Partial<React.ComponentProps<typeof FirstTransaction>> = {}) =>
  render(<FirstTransaction currency="EUR" monthlyCosts={null} onRecorded={() => undefined} onRetry={() => undefined} onSkip={() => undefined} {...overrides} />);

const question = () => screen.getByRole('heading', { name: 'What do you have today?' });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('FirstTransaction: what do you have today', () => {
  it('asks on the page, not in a dialog, and starts the reader on the question', () => {
    renderIt();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(question()).toHaveFocus();
    expect(screen.getByText('Start with one thing. The rest can wait.')).toBeInTheDocument();
    for (const name of ['An investment', 'Cash', 'Skip for now']) expect(screen.getByRole('button', { name })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/purchase/i);
  });

  it('shows no figure when nothing is known', () => {
    const { container } = renderIt();
    expect(container.textContent).not.toMatch(/\d/);
  });

  it('shows the real fixed costs when the home was saved first', () => {
    renderIt({ monthlyCosts: '€1,200' });
    expect(screen.getByText('Your fixed costs come to €1,200 a month.')).toBeInTheDocument();
  });

  it.each([
    ['An investment', 'form BOUGHT EUR'],
    ['Cash', 'form DEPOSIT EUR'],
  ])('turns into the short form for "%s", and back returns to the question', (choice, form) => {
    renderIt();
    click(choice);
    expect(screen.getByRole('button', { name: form })).toBeInTheDocument();

    click('Back');
    expect(screen.getByRole('button', { name: choice })).toBeInTheDocument();
    expect(question()).toHaveFocus();
  });

  it('can be put off without recording anything', () => {
    const onSkip = vi.fn();
    const onRecorded = vi.fn();
    renderIt({ onSkip, onRecorded });
    click('Skip for now');
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(onRecorded).not.toHaveBeenCalled();
  });

  it('says it is saved until the figures arrive, and offers to ask again if they are slow', () => {
    const onRecorded = vi.fn();
    const onRetry = vi.fn();
    renderIt({ onRecorded, onRetry });
    click('An investment');
    click('form BOUGHT EUR');

    expect(onRecorded).toHaveBeenCalledWith({ type: 'BOUGHT', name: 'Apple Inc.' });
    expect(screen.getByRole('status')).toHaveTextContent('Saved. Adding up your total…');
    const again = screen.getByRole('button', { name: 'Try again' });
    expect(again).toHaveClass('first-steps__late');
    fireEvent.click(again);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
