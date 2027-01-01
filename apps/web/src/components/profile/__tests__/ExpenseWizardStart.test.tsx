import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makePhase } from '../../../test/fixtures';
import { createMemoryStorage } from '../../../test/memoryStorage';
import ExpenseWizard from '../ExpenseWizard';

afterEach(() => vi.unstubAllGlobals());

describe('the first step of adding an expense', () => {
  it('goes on to reviewing the PDFs chosen there', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    vi.stubGlobal('localStorage', createMemoryStorage({ auth_token: 'tok' }));
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() }));
    render(<ExpenseWizard phases={[makePhase()]} context={{ today: '2026-10-31', countryCode: 'ES', history: [] }} onSubmitReceipt={vi.fn()} onSubmitRate={vi.fn()} onClose={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Choose bill PDFs'), { target: { files: [new File(['x'], 'enero.pdf', { type: 'application/pdf' })] } });

    expect(screen.getByRole("dialog", { name: "Add a bill from a PDF" })).toBeInTheDocument();
  });
});
