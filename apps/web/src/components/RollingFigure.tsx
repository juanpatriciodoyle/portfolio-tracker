import { useReducedMotion } from 'motion/react';
import { createElement, useRef, useState, type CSSProperties } from 'react';
import { useAnimatedFigure } from '../hooks/useAnimatedFigure';
import { figureText, splitCents, type Figure } from '../lib/money';

interface RollingFigureProps {
  /** The number and how it is written for its currency and language. */
  figure: Figure;
  /** Draw the cents smaller and quieter: the whole amount is what the eye should read. */
  quietCents?: boolean;
  /** The figure is already known when it first appears (it comes from memory): no entrance, it only rolls when it changes. */
  settled?: boolean;
}

const DIGIT = /\d/;

/**
 * Each digit is a window over a strip of 0 to 9 that slides to its place. Digits are counted from the right, so the
 * units stay the units when the figure gets longer. The strip is drawn by the stylesheet: the text stays the real figure.
 */
function digitsOf(text: string) {
  let place = (text.match(/\d/g) ?? []).length;
  return [...text].map((character, index) => {
    if (!DIGIT.test(character)) return <span key={`symbol-${text.length - index}`}>{character}</span>;
    place -= 1;
    return (
      <span key={`digit-${place}`} className="roll__digit">
        <span className="roll__value">{character}</span>
        <span className="roll__strip" style={{ transform: `translateY(${Number(character) * -10}%)` } satisfies CSSProperties} />
      </span>
    );
  });
}

/**
 * A figure whose digits roll into place. It arrives as plain stylesheet digits; once nothing is moving, the figure that
 * can also fade digits in and out takes its place unseen. Assistive technology reads the final figure, never the ones
 * on the way.
 */
export default function RollingFigure({ figure, quietCents = false, settled = false }: RollingFigureProps) {
  // Only how it first appeared matters: a later change of `settled` must not cut an entrance short or replay it.
  const [enters] = useState(!settled);
  const text = figureText(figure);
  const { whole, cents } = quietCents ? splitCents(text) : { whole: text, cents: '' };
  const node = useRef<HTMLSpanElement>(null);
  // With less motion asked for, the digits change in place: the stylesheet drops their travel, and nothing takes over.
  const Animated = useAnimatedFigure(node, text, useReducedMotion() !== true);

  // Not `<Animated />`: it is one component, fetched once, and not one made while rendering.
  if (Animated) return createElement(Animated, { figure, text, quietCents: cents !== '' });

  return (
    <span ref={node} role="img" aria-label={text} className={`roll${enters ? ' roll--enter' : ''}`}>
      {digitsOf(whole)}
      {cents && <span className="hero__cents">{digitsOf(cents)}</span>}
    </span>
  );
}
