import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeProfile } from '../../test/fixtures';
import FirstMonth from '../FirstMonth';

const data = vi.hoisted(() => ({ profileStatus: 'ready' as string, profile: null as unknown, reloads: 0 }));
vi.mock('../../hooks/useProfile', () => ({
  useProfile: () => ({ status: data.profileStatus, profile: data.profile, save: vi.fn(), reload: () => (data.reloads += 1) }),
}));
vi.mock('../../hooks/useLivingPhases', () => ({ useLivingPhases: () => ({ status: 'ready', asOf: '2026-12-26', createPhase: vi.fn(), reload: vi.fn() }) }));
// The questions have their own tests: here they are a stand-in that says what it was given, and can move, finish or be closed.
vi.mock('../profile/OnboardingWizard', () => ({
  default: ({ inline, accountName, today, defaultCurrency, onFinished, onClose }: {
    inline: { lead: string; closeLabel: string; onStepChange: (step: number) => void };
    accountName: string;
    today: string;
    defaultCurrency: string;
    onFinished: () => void;
    onClose: () => void;
  }) => (
    <div>
      <p>{inline.lead}</p>
      <p>
        {accountName} {today} {defaultCurrency}
      </p>
      <button type="button" onClick={() => inline.onStepChange(1)}>
        next question
      </button>
      <button type="button" onClick={onFinished}>
        finish
      </button>
      <button type="button" onClick={onClose}>
        {inline.closeLabel}
      </button>
    </div>
  ),
}));

const renderIt = (overrides: Partial<React.ComponentProps<typeof FirstMonth>> = {}) =>
  render(<FirstMonth recorded={null} currency="EUR" accountName="Ana" onStepChange={() => undefined} onSaved={() => undefined} onSkip={() => undefined} {...overrides} />);

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  data.profileStatus = 'ready';
  data.profile = makeProfile({ fullName: null });
  data.reloads = 0;
});

describe('FirstMonth: the three questions inside the first run', () => {
  it.each([
    [{ type: 'BOUGHT', name: 'Apple Inc.' } as const, 'Apple Inc. is in. Three quick questions show how much of your month it could cover.'],
    [{ type: 'DEPOSIT', name: null } as const, 'Your cash is in. Three quick questions show how much of your month it could cover.'],
    [null, 'Three quick questions show how much of your month your portfolio could cover.'],
  ])('says why it is asking, fitted to what was just saved (%o)', (recorded, lead) => {
    renderIt({ recorded });
    expect(screen.getByText(lead)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks with the account name, today and the currency, and says which question is up', () => {
    const onStepChange = vi.fn();
    renderIt({ onStepChange });
    expect(screen.getByText('Ana 2026-12-26 EUR')).toBeInTheDocument();
    click('next question');
    expect(onStepChange).toHaveBeenCalledWith(1);
  });

  it('reports the home saved, and can be put off', () => {
    const onSaved = vi.fn();
    const onSkip = vi.fn();
    renderIt({ onSaved, onSkip });
    click('finish');
    click('Skip for now');
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  it('keeps the reader in the dialog while the profile is on its way', () => {
    data.profileStatus = 'loading';
    data.profile = null;
    renderIt();
    expect(screen.getByRole('status')).toHaveFocus();
  });

  it('says so when the profile cannot be read, and offers to try again or put it off', () => {
    data.profileStatus = 'encryption-unavailable';
    data.profile = null;
    const onSkip = vi.fn();
    renderIt({ onSkip });
    click('Try again');
    expect(data.reloads).toBe(1);
    click('Skip for now');
    expect(onSkip).toHaveBeenCalledTimes(1);
  });
});
