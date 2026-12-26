import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import Modal from '../Modal';

const dialog = (
  <Modal label="questions" onClose={() => undefined}>
    <button type="button">inside</button>
  </Modal>
);

describe('Modal: handing focus back', () => {
  it('returns it to whatever opened the dialog without moving the page', () => {
    const opener = document.body.appendChild(document.createElement('button'));
    opener.focus();
    const view = render(dialog);
    const focus = vi.spyOn(opener, 'focus');

    view.unmount();

    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    opener.remove();
  });
});

describe('Modal: a dialog that cannot be closed', () => {
  it('draws no close button and stays on Escape and on a press on the backdrop', () => {
    render(
      <Modal label="first run" calm steady>
        <button type="button">inside</button>
      </Modal>,
    );
    const panel = screen.getByRole('dialog', { name: 'first run' });
    expect(panel).toHaveClass('dialog--steady');
    expect(panel.parentElement).toHaveClass('dialog-backdrop--calm');
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();

    fireEvent.keyDown(panel, { key: 'Escape' });
    fireEvent.mouseDown(panel.parentElement as HTMLElement);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('closes on each of them when it can be closed', () => {
    const onClose = vi.fn();
    render(
      <Modal label="log" onClose={onClose}>
        <p>inside</p>
      </Modal>,
    );
    const panel = screen.getByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.keyDown(panel, { key: 'Escape' });
    fireEvent.mouseDown(panel.parentElement as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
