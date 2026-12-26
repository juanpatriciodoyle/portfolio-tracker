import '@testing-library/jest-dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import { useReducedMotion } from 'motion/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { countFigure } from '../../lib/money';

vi.mock('motion/react', async (original) => ({ ...(await original<typeof import('motion/react')>()), useReducedMotion: vi.fn(() => false) }));
vi.mock('../AnimatedFigure', () => ({ default: ({ text }: { text: string }) => <span role="img" aria-label={text} data-testid="live" /> }));

const still = useReducedMotion as unknown as ReturnType<typeof vi.fn>;
/** What the browser says is moving inside an element; the test DOM does not have it at all. */
let moving: Array<{ finished: Promise<unknown> }> = [];
const withAnimationsKnown = () => Object.assign(HTMLElement.prototype, { getAnimations: () => moving });
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

/** A fresh component each time: the animated figure is only ever fetched once per page. */
async function show(value: number) {
  vi.resetModules();
  const { default: RollingFigure } = await import('../RollingFigure');
  return render(<RollingFigure figure={countFigure(value, 'en-US')} />);
}

beforeEach(() => {
  moving = [];
  still.mockReturnValue(false);
});
afterEach(() => {
  delete (HTMLElement.prototype as Partial<HTMLElement>).getAnimations;
});

describe('handing a figure over to the animated one', () => {
  it('happens once no digit is moving, without changing what it reads as', async () => {
    withAnimationsKnown();
    await show(1284);

    await waitFor(() => expect(screen.getByTestId('live')).toBeInTheDocument());
    expect(screen.getByRole('img')).toHaveAccessibleName('1,284');
  });

  it('waits for a roll in progress', async () => {
    let arrive: () => void = () => undefined;
    moving = [{ finished: new Promise<void>((resolve) => (arrive = resolve)) }];
    withAnimationsKnown();
    await show(1284);

    await settle();
    expect(screen.queryByTestId('live')).not.toBeInTheDocument();
    arrive();

    await waitFor(() => expect(screen.getByTestId('live')).toBeInTheDocument());
  });

  it('never happens with less motion asked for', async () => {
    still.mockReturnValue(true);
    withAnimationsKnown();
    await show(7);

    await settle();
    expect(screen.queryByTestId('live')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: '7' })).toHaveClass('roll');
  });

  it('never happens where the browser cannot say what is moving', async () => {
    await show(7);

    await settle();
    expect(screen.queryByTestId('live')).not.toBeInTheDocument();
  });

  it('keeps the figure when its code cannot be fetched', async () => {
    vi.doMock('../AnimatedFigure', () => {
      throw new Error('offline');
    });
    withAnimationsKnown();
    await show(7);

    await settle();
    expect(screen.getByRole('img', { name: '7' }).querySelector('.roll__strip')).not.toBeNull();
    vi.doUnmock('../AnimatedFigure');
  });
});
