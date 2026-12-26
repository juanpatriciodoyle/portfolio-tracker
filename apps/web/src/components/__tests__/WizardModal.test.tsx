import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '../../i18n/LocaleProvider';
import WizardModal from '../wizard/WizardModal';

const STEPS = [
  { id: 'one', label: 'One' },
  { id: 'two', label: 'Two' },
];

const wizard = (stepIndex: number) => (
  <LocaleProvider>
    <WizardModal title="Flow" steps={STEPS} stepIndex={stepIndex} heading={`Question ${stepIndex + 1}`} finishLabel="Done" onBack={vi.fn()} onNext={vi.fn()} onClose={vi.fn()}>
      <input aria-label="Answer" />
    </WizardModal>
  </LocaleProvider>
);

const direction = () => screen.getByRole('group').getAttribute('data-direction');

describe('WizardModal', () => {
  it('hands focus back to the button that opened it, though its first field takes focus as it opens', () => {
    const opener = document.body.appendChild(document.createElement('button'));
    opener.focus();
    const view = render(wizard(0));
    expect(screen.getByLabelText('Answer')).toHaveFocus();

    view.unmount();

    expect(opener).toHaveFocus();
    opener.remove();
  });

  it('brings each step in from the side the person is heading to', () => {
    const { rerender } = render(wizard(0));
    expect(direction()).toBe('forward');

    rerender(wizard(1));
    expect(direction()).toBe('forward');

    rerender(wizard(0));
    expect(direction()).toBe('back');

    // A re-render on the same step keeps the side it came from.
    rerender(wizard(0));
    expect(direction()).toBe('back');
  });
});
