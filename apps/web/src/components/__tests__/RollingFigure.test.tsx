import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { countFigure, gainPercentFigure, minorFigure, type Figure } from '../../lib/money';
import RollingFigure from '../RollingFigure';

const euros = (cents: number) => minorFigure(cents, 'EUR', 'en-US');
/** "-€1,205.40": a loss with its cents, which `moneyFigure` would hide from 1,000 up. */
const LOSS: Figure = { value: -1205.4, locale: 'en-US', format: { style: 'currency', currency: 'EUR' } };

/** Where each digit's strip has rolled to, in reading order. */
const rolledTo = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('.roll__strip')].map((strip) => strip.style.transform);

const at = (...digits: number[]) => digits.map((digit) => `translateY(${digit * -10}%)`);

describe('RollingFigure', () => {
  it('reads as the final figure, in its text and to assistive technology', () => {
    render(<RollingFigure figure={LOSS} quietCents />);
    const figure = screen.getByRole('img', { name: '-€1,205.40' });

    expect(figure).toHaveTextContent('-€1,205.40');
    expect(figure.querySelector('.hero__cents')).toHaveTextContent('.40');
  });

  it('rolls each digit to its place and leaves signs and separators still', () => {
    const { container } = render(<RollingFigure figure={gainPercentFigure(12.5, 'de-DE')} />);

    expect(rolledTo(container)).toEqual(at(1, 2, 5, 0));
    expect(container.querySelectorAll('.roll__digit')).toHaveLength(4);
  });

  it('enters from zero on arrival, but not when the figure was already known', () => {
    render(<RollingFigure figure={countFigure(48, 'en-US')} />);
    expect(screen.getByRole('img')).toHaveClass('roll--enter');

    render(<RollingFigure figure={countFigure(30, 'en-US')} settled />);
    expect(screen.getByRole('img', { name: '30' })).not.toHaveClass('roll--enter');
  });

  it('keeps the units as the units when the figure grows or shrinks, so they roll from where they stood', () => {
    const { container, rerender } = render(<RollingFigure figure={euros(99_800)} settled />);
    const units = () => [...container.querySelectorAll('.roll__digit')].at(-1);
    const before = units();

    rerender(<RollingFigure figure={euros(100_300)} settled />);
    expect(units()).toBe(before);
    expect(rolledTo(container)).toEqual(at(1, 0, 0, 3));

    rerender(<RollingFigure figure={euros(700)} settled />);
    expect(units()).toBe(before);
    expect(rolledTo(container)).toEqual(at(7));
  });
});
