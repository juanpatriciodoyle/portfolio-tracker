import '@testing-library/jest-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Criptico } from '../../../../contracts/criptico';
import { CripticoBoard } from '../CripticoBoard';

const clue: Criptico = {
  id: 'example.com:2027-01-01',
  day: '2027-01-01',
  parts: [
    { text: 'Luz del puerto', role: 'def' },
    { text: ' revuelta', role: 'ind' },
  ],
  answer: 'EL FARO',
  explanation: 'Así funciona la pista.',
  author: 'Ana',
  site: { name: 'Ejemplo', url: 'https://example.com' },
};

const draw = () => {
  const props = { onSolved: vi.fn(), onDone: vi.fn(), onType: vi.fn() };
  const view = render(<CripticoBoard clue={clue} {...props} />);
  return { ...props, ...view };
};
const field = () => screen.getByRole('textbox', { name: 'Answer, 6 letters' }) as HTMLInputElement;
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const boxes = () => [...document.querySelectorAll('.sea-board__box')].map((box) => box.textContent).join('');
const hint = () => fireEvent.click(screen.getByRole('button', { name: 'Give me a hint' }));

afterEach(() => vi.useRealTimers());

describe('CripticoBoard', () => {
  it('shows the clue, the word lengths, who set it and where it comes from, ready to type', () => {
    draw();
    expect(field()).toHaveFocus();
    expect(screen.getByText('(2, 4)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ejemplo' })).toHaveAttribute('href', 'https://example.com');
    expect(screen.getByText(/by Ana/)).toBeInTheDocument();
  });

  it('fills the boxes with letters only, and marks a full wrong answer', () => {
    const { onType, onSolved } = draw();
    type('el-1ga');
    expect(boxes()).toBe('ELGA');
    expect(onType).toHaveBeenCalledTimes(1);
    type('elgato');
    expect(document.querySelector('.sea-board__boxes')).toHaveAttribute('data-wrong');
    expect(onSolved).not.toHaveBeenCalled();
    // Taking one out is not typing
    type('elgat');
    expect(onType).toHaveBeenCalledTimes(2);
  });

  it('says once that it is solved, explains the clue, and closes itself after a while', () => {
    vi.useFakeTimers();
    const { onSolved, onDone } = draw();
    type('elfaro');
    expect(onSolved).toHaveBeenCalledExactlyOnceWith(0);
    expect(screen.getByRole('status')).toHaveTextContent('Solved. Así funciona la pista.');
    expect(field()).toHaveAttribute('readonly');
    act(() => void vi.advanceTimersByTime(5999));
    expect(onDone).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('helps with the definition, then the indicator, then letters, counting the helps it took', () => {
    const { onSolved } = draw();
    const part = (text: string) => screen.getByText(text, { normalizer: (value) => value });
    hint();
    expect(part('Luz del puerto')).toHaveAttribute('data-role', 'def');
    expect(part(' revuelta')).not.toHaveAttribute('data-role');
    hint();
    expect(part(' revuelta')).toHaveAttribute('data-role', 'ind');
    type('lfaro');
    hint();
    // The letter given takes the place of the first one typed.
    expect(boxes()).toBe('EFARO');
    type('lfaro');
    expect(onSolved).toHaveBeenCalledExactlyOnceWith(3);
    expect(field()).toHaveValue('LFARO');
  });

  it('keeps the caret at the end and does not submit the page', () => {
    draw();
    expect(fireEvent.keyDown(field(), { key: 'ArrowLeft' })).toBe(false);
    expect(fireEvent.keyDown(field(), { key: 'a' })).toBe(true);
    expect(fireEvent.submit(field().closest('form') as HTMLFormElement)).toBe(false);
    field().blur();
    fireEvent.click(document.querySelector('.sea-board__boxes') as Element);
    expect(field()).toHaveFocus();
  });
});
