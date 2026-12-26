import * as m from 'motion/react-m';
import { MARK } from '../lib/motionTokens';

interface SlidingIndicatorProps {
  /** Shared by the choices of one control, so the mark travels between them. Unique per control on the page. */
  id: string;
  /** The choice it sits on: it is measured again only when this changes. */
  choice: string;
  className: string;
  /** Given here, not in the stylesheet, so Motion can keep the corners true while it stretches. */
  radius?: number;
  /** `position` for choices that wrap onto rows, where the mark travels both ways. */
  layout?: 'x' | 'position';
}

/** The mark behind (or under) the chosen option of a segmented control: it slides to the next one instead of jumping. */
export default function SlidingIndicator({ id, choice, className, radius, layout = 'x' }: SlidingIndicatorProps) {
  // `layout="x"`: a choice can move the whole control up or down the page (a shorter figure above it), and the mark must
  // not arrive flying in from where the control used to be.
  return <m.span layout={layout} layoutId={id} layoutDependency={choice} className={className} style={{ borderRadius: radius }} transition={MARK} aria-hidden="true" />;
}
