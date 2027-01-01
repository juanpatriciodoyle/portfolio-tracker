import '@testing-library/jest-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HomeSection } from '../../contracts';
import HomeSections from '../HomeSections';

// Motion's own dragging needs a real layout: here it records what it was asked, and the test plays the drag.
const motion = vi.hoisted(() => ({ start: vi.fn(), drags: new Map<string, { onDragStart: () => void; onDragEnd: () => void }>() }));
vi.mock('motion/react', () => ({ useDragControls: () => ({ start: motion.start }) }));
vi.mock('motion/react-m', () => ({
  Reorder: {
    Group: ({ children }: { children: import('react').ReactNode }) => <div>{children}</div>,
    Item: (props: { value: string; className: string; children: import('react').ReactNode; onDragStart: () => void; onDragEnd: () => void }) => {
      motion.drags.set(props.value, props);
      return (
        <div className={props.className} data-section={props.value}>
          {props.children}
        </div>
      );
    },
  },
}));

const order: HomeSection[] = ['CHART', 'HOLDINGS'];
const names: Partial<Record<HomeSection, string>> = { CHART: 'Value', HOLDINGS: 'Holdings' };

const draw = (movable = true) => {
  const props = { onReorder: vi.fn(), onDrop: vi.fn(), onMove: vi.fn() };
  render(<HomeSections order={order} section={(key) => ({ name: names[key]!, content: <p>{key}</p> })} movable={movable} {...props} />);
  return props;
};
const handle = () => screen.getByRole('button', { name: 'Move Value' });
const block = () => document.querySelector('[data-section="CHART"]') as HTMLElement;

beforeEach(() => motion.start.mockClear());

describe('HomeSections', () => {
  it('has no handles until the order can be saved', () => {
    draw(false);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('CHART')).toBeInTheDocument();
  });

  it('ignores other keys and moves that go nowhere', () => {
    const { onMove } = draw();
    expect(fireEvent.keyDown(handle(), { key: 'a' })).toBe(true);
    fireEvent.keyDown(handle(), { key: 'ArrowUp' });
    expect(onMove).not.toHaveBeenCalled();
    fireEvent.keyDown(handle(), { key: 'End' });
    expect(onMove).toHaveBeenCalledWith(['HOLDINGS', 'CHART']);
    expect(screen.getByText('Value, now 2 of 2.')).toBeInTheDocument();
  });

  it('starts a drag from the handle with the main button only', () => {
    draw();
    // The secondary button is left to the browser
    expect(fireEvent.pointerDown(handle(), { button: 2 })).toBe(true);
    expect(motion.start).not.toHaveBeenCalled();
    // Prevented, so the drag selects no text
    expect(fireEvent.pointerDown(handle(), { button: 0 })).toBe(false);
    expect(motion.start).toHaveBeenCalledTimes(1);
  });

  it('marks the section while it is dragged, and says where it landed', () => {
    const { onDrop } = draw();
    act(() => motion.drags.get('CHART')!.onDragStart());
    expect(block()).toHaveClass('is-dragging');
    act(() => motion.drags.get('CHART')!.onDragEnd());
    expect(block()).not.toHaveClass('is-dragging');
    expect(onDrop).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Value, now 1 of 2.')).toBeInTheDocument();
  });
});
