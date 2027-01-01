import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeTransaction } from '../../test/fixtures';
import DeleteTransactionButton from '../DeleteTransactionButton';

const open = () => {
  render(
    <>
      <p>outside</p>
      <DeleteTransactionButton tx={makeTransaction()} onDeleted={vi.fn()} onStale={vi.fn()} />
    </>,
  );
  fireEvent.click(screen.getByRole('button', { name: /^Delete Buy/ }));
};
const question = () => screen.queryByRole('alertdialog');
const answer = (name: string) => screen.getByRole('button', { name });

afterEach(() => vi.restoreAllMocks());

describe('DeleteTransactionButton: the question', () => {
  it.each([
    ['a press elsewhere', () => fireEvent.mouseDown(screen.getByText('outside'))],
    ['scrolling', () => fireEvent.scroll(window)],
    ['resizing', () => fireEvent(window, new Event('resize'))],
    ['its own button again', () => fireEvent.click(screen.getByRole('button', { name: /^Delete Buy/ }))],
  ])('goes away on %s', (_, leave) => {
    open();
    leave();
    expect(question()).not.toBeInTheDocument();
  });

  it('stays on a press inside it', () => {
    open();
    fireEvent.mouseDown(question() as HTMLElement);
    expect(question()).toBeInTheDocument();
  });

  it('keeps Tab between its two answers', () => {
    open();
    answer('Delete').focus();
    expect(fireEvent.keyDown(answer('Delete'), { key: 'Tab' })).toBe(false);
    expect(answer('Cancel')).toHaveFocus();
    expect(fireEvent.keyDown(answer('Cancel'), { key: 'Tab', shiftKey: true })).toBe(false);
    expect(answer('Delete')).toHaveFocus();
    expect(fireEvent.keyDown(answer('Delete'), { key: 'a' })).toBe(true);
  });

  it('opens above its button when there is no room below', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: 700, bottom: 730, left: 500, right: 530 } as DOMRect);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(768);
    open();
    expect(parseFloat((question() as HTMLElement).style.top)).toBeLessThan(700);
  });
});
