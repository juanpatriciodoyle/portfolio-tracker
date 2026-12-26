import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ONBOARDING_KEY } from '../profile/onboardingFlow';
import { markOpen, saveDraft, wasOpen } from '../../lib/stepDraft';
import { createMemoryStorage } from '../../test/memoryStorage';
import { makeProfile } from '../../test/fixtures';
import FirstMonth from '../FirstMonth';

const data = vi.hoisted(() => ({ profileStatus: 'ready' as string, profile: null as unknown }));
vi.mock('../../hooks/useProfile', () => ({ useProfile: () => ({ status: data.profileStatus, profile: data.profile, save: vi.fn() }) }));
vi.mock('../../hooks/useLivingPhases', () => ({ useLivingPhases: () => ({ status: 'ready', asOf: '2026-12-26', createPhase: vi.fn() }) }));
// The questions have their own tests: here they are a stand-in that says what it was given, and can finish or be closed.
vi.mock('../profile/OnboardingWizard', () => ({
  default: ({ accountName, today, defaultCurrency, onFinished, onClose }: { accountName: string; today: string; defaultCurrency: string; onFinished: () => void; onClose: () => void }) => (
    <div role="dialog" aria-label="questions">
      <p>
        {accountName} {today} {defaultCurrency}
      </p>
      <button type="button" onClick={onFinished}>
        finish
      </button>
      <button type="button" onClick={onClose}>
        cancel
      </button>
    </div>
  ),
}));

const renderIt = (overrides: Partial<React.ComponentProps<typeof FirstMonth>> = {}) =>
  render(<FirstMonth recorded={null} currency="EUR" accountName="Ana" onSaved={() => undefined} onSkip={() => undefined} onOpenProfile={() => undefined} {...overrides} />);

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  vi.stubGlobal('sessionStorage', createMemoryStorage());
  data.profileStatus = 'ready';
  data.profile = makeProfile({ fullName: null });
});

describe('FirstMonth: how much of your month could it cover', () => {
  it.each([
    [{ type: 'BOUGHT', name: 'Apple Inc.' } as const, 'Apple Inc. is in. How much of your month could it cover?'],
    [{ type: 'DEPOSIT', name: null } as const, 'Your cash is in. How much of your month could it cover?'],
    [null, 'How much of your month could your portfolio cover?'],
  ])('names what was just saved (%o), and starts the reader there', (recorded, heading) => {
    renderIt({ recorded });
    expect(screen.getByRole('heading', { name: heading })).toHaveFocus();
  });

  it('opens nothing by itself', () => {
    renderIt();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks the three questions right here, and reports the home once they have left', async () => {
    const onSaved = vi.fn();
    renderIt({ onSaved });
    click('Tell us about yourself');
    expect(screen.getByRole('dialog')).toHaveTextContent('Ana 2026-12-26 EUR');
    expect(wasOpen(sessionStorage, ONBOARDING_KEY)).toBe(true);

    click('finish');
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(wasOpen(sessionStorage, ONBOARDING_KEY)).toBe(false);
  });

  it('reports nothing when the questions are closed without finishing', () => {
    const onSaved = vi.fn();
    renderIt({ onSaved });
    click('Tell us about yourself');
    click('cancel');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('brings the questions back after a refresh that happened while they were open', () => {
    markOpen(sessionStorage, ONBOARDING_KEY);
    saveDraft(sessionStorage, ONBOARDING_KEY, {
      step: 1,
      values: { answers: { countryCode: 'ES', city: 'Madrid', currency: 'EUR', monthlyIncome: '', rent: '', paysNoRent: false, movedIn: '' } },
    });
    renderIt();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('can be put off', () => {
    const onSkip = vi.fn();
    renderIt({ onSkip });
    click('Skip for now');
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('goes to the profile page, which says what is wrong, when the profile cannot be read', () => {
    data.profileStatus = 'encryption-unavailable';
    data.profile = null;
    const onOpenProfile = vi.fn();
    renderIt({ onOpenProfile });
    click('Tell us about yourself');
    expect(onOpenProfile).toHaveBeenCalledTimes(1);
  });
});
