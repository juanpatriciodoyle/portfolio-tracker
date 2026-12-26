import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { describe, expect, it } from 'vitest';
import { useMoreBelow } from '../useMoreBelow';

function Box({ rows }: { rows: number }) {
  const box = useRef<HTMLDivElement>(null);
  const more = useMoreBelow(box, rows);
  return (
    <div ref={box} data-testid="box">
      {String(more)}
    </div>
  );
}

/** A box 360 tall holding this much, as a browser would measure it. */
const size = (box: HTMLElement, content: number) =>
  Object.defineProperties(box, { scrollHeight: { value: content, configurable: true }, clientHeight: { value: 360, configurable: true } });

describe('useMoreBelow', () => {
  it('is true while the box can scroll further down, and false at its foot', () => {
    render(<Box rows={1} />);
    const box = screen.getByTestId('box');
    expect(box).toHaveTextContent('false');

    size(box, 500);
    fireEvent.scroll(box);
    expect(box).toHaveTextContent('true');

    box.scrollTop = 140;
    fireEvent.scroll(box);
    expect(box).toHaveTextContent('false');
  });

  it('looks again when what is in the box changes', () => {
    const { rerender } = render(<Box rows={1} />);
    const box = screen.getByTestId('box');
    size(box, 500);

    rerender(<Box rows={2} />);

    expect(box).toHaveTextContent('true');
  });
});
