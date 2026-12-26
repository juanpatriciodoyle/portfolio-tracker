import { LazyMotion } from 'motion/react';
import { useState } from 'react';
import { AnimateNumber } from 'motion-plus/react';
import type { Figure } from '../lib/money';
import { LEAVE, ROLL } from '../lib/motionTokens';

/** Digits turn on a spring, upwards on a gain and downwards on a loss; widths change at once; a digit that comes or goes fades. */
const TRANSITION = { ...ROLL, width: { duration: 0 }, opacity: LEAVE };
/** The mask around the digits is taller than the line. Taken back, so the figure keeps its height and its baseline. */
const SAME_LINE = { lineHeight: 'inherit', marginBlock: 'calc(-1 * var(--mask-height, 0.15em))', verticalAlign: 'calc(var(--mask-height, 0.15em) / 2)' };

const loadFeatures = () => import('../lib/motionFeatures').then((module) => module.default);

export interface AnimatedFigureProps {
  figure: Figure;
  /** What it reads as: the label assistive technology is given. */
  text: string;
  quietCents: boolean;
}

/** The figure `RollingFigure` hands over to. Its own file, so AnimateNumber arrives after the first paint. */
export default function AnimatedFigure({ figure, text, quietCents }: AnimatedFigureProps) {
  // Until the figure first changes its sections size themselves (see `.roll--untouched` in the stylesheet).
  const [arrived] = useState(text);
  const [changed, setChanged] = useState(false);
  if (!changed && text !== arrived) setChanged(true);

  return (
    // AnimateNumber is built on `motion` elements, which the app's strict `LazyMotion` refuses: this is the one exception.
    <LazyMotion features={loadFeatures} strict={false}>
      <span role="img" aria-label={text} className={`roll roll--live${changed ? '' : ' roll--untouched'}${quietCents ? ' roll--quiet' : ''}`}>
        <AnimateNumber locales={figure.locale} format={figure.format} suffix={figure.suffix} transition={TRANSITION} style={SAME_LINE}>
          {figure.value}
        </AnimateNumber>
      </span>
    </LazyMotion>
  );
}
