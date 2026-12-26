import { render } from '@testing-library/react';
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
