import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Modal from '../Modal';

const tab = (shiftKey = false) => fireEvent.keyDown(document.activeElement as Element, { key: 'Tab', shiftKey });
const button = (name: string) => screen.getByRole('button', { name, hidden: true });

describe('Modal: Tab stays inside', () => {
  it('wraps from the last control to the first and back, skipping what is inert', () => {
    render(
      <Modal label="log" onClose={() => undefined}>
        <button type="button">one</button>
        <button type="button">two</button>
        <div inert>
          <button type="button">leaving</button>
        </div>
      </Modal>,
    );
    button('two').focus();
    expect(tab()).toBe(false);
    expect(button('Close')).toHaveFocus();
    expect(tab(true)).toBe(false);
    expect(button('two')).toHaveFocus();
    // In the middle the browser moves the focus itself
    button('one').focus();
    expect(tab()).toBe(true);
    expect(tab(true)).toBe(true);
  });

  it('does nothing with no controls to move between', () => {
    render(
      <Modal label="wait">
        <p>reading</p>
      </Modal>,
    );
    expect(fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Tab' })).toBe(true);
  });
});
