import type { ReactNode } from 'react';
import { LazyMotion, MotionConfig } from 'motion/react';

const loadFeatures = () => import('../lib/motionFeatures').then((module) => module.default);

/**
 * Motion for the whole app. Only the small `m` elements are in the first download; what animates them follows. Whoever
 * asked for less motion gets no movement. `strict` refuses the heavy `motion` elements.
 */
export default function MotionRoot({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={loadFeatures} strict>
        {children}
      </LazyMotion>
    </MotionConfig>
  );
}
