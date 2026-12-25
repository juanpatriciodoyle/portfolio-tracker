import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import RollingFigure from '../RollingFigure';

/** Where each digit's strip has rolled to, in reading order. */
const rolledTo = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('.roll__strip')].map((strip) => strip.style.transform);

const at = (...digits: number[]) => digits.map((digit) => `translateY(${digit * -10}%)`);

describe('RollingFigure', () => {
  it('reads as the final figure, in its text and to assistive technology', () => {
    render(<RollingFigure text="-€1,205.40" quietCents />);
    const figure = screen.getByRole('img', { name: '-€1,205.40' });

    expect(figure).toHaveTextContent('-€1,205.40');
    expect(figure.querySelector('.hero__cents')).toHaveTextContent('.40');
  });

  it('rolls each digit to its place and leaves signs and separators still', () => {
    const { container } = render(<RollingFigure text="+12,50%" />);

    expect(rolledTo(container)).toEqual(at(1, 2, 5, 0));
    expect(container.querySelectorAll('.roll__digit')).toHaveLength(4);
  });

  it('enters from zero on arrival, but not when the figure was already known', () => {
    render(<RollingFigure text="48" />);
    expect(screen.getByRole('img')).toHaveClass('roll--enter');

    render(<RollingFigure text="30" settled />);
    expect(screen.getByRole('img', { name: '30' })).not.toHaveClass('roll--enter');
  });

  it('keeps the units as the units when the figure grows or shrinks, so they roll from where they stood', () => {
    const { container, rerender } = render(<RollingFigure text="€998" settled />);
    const units = () => [...container.querySelectorAll('.roll__digit')].at(-1);
    const before = units();

    rerender(<RollingFigure text="€1,003" settled />);
    expect(units()).toBe(before);
    expect(rolledTo(container)).toEqual(at(1, 0, 0, 3));

    rerender(<RollingFigure text="€7" settled />);
    expect(units()).toBe(before);
    expect(rolledTo(container)).toEqual(at(7));
  });
});
