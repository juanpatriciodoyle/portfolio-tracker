import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Reveal from '../Reveal';

let arrive: (isIntersecting: boolean) => void;
const disconnect = vi.fn();
let reduced = false;
let top = 2000;

beforeEach(() => {
  reduced = false;
  top = 2000;
  disconnect.mockClear();
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        arrive = (isIntersecting) => callback([{ isIntersecting }]);
      }
      observe() {}
      disconnect = disconnect;
    },
  );
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ top }) as DOMRect);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const draw = () => {
  render(
    <Reveal className="panel">
      <p>inside</p>
    </Reveal>,
  );
  return screen.getByText('inside').parentElement as HTMLElement;
};

describe('Reveal', () => {
  it('holds a panel below the fold until it scrolls into view', () => {
    const panel = draw();
    expect(panel).toHaveClass('reveal', 'panel');
    expect(panel).toHaveAttribute('data-reveal', 'pending');
    arrive(false);
    expect(panel).toHaveAttribute('data-reveal', 'pending');
    arrive(true);
    expect(panel).toHaveAttribute('data-reveal', 'shown');
    expect(disconnect).toHaveBeenCalled();
  });

  it.each([
    ['already on screen', () => (top = 10)],
    ['with reduced motion', () => (reduced = true)],
    ['without IntersectionObserver', () => vi.stubGlobal('IntersectionObserver', undefined)],
  ])('is simply there %s', (_, arrange) => {
    arrange();
    expect(draw()).not.toHaveAttribute('data-reveal');
  });
});
