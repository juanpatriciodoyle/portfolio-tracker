import { AnimatePresence, useIsPresent, useReducedMotion } from 'motion/react';
import * as m from 'motion/react-m';
import type { ReactNode } from 'react';
import { LEAVE, MOVE } from '../lib/motionTokens';

/* Uncovered from the top edge down. The sides and the foot reach well past the box, as what is in it may be wider than
   it is (the allocation views run across two columns) or grow past it (a slice lifted under the pointer). */
const SHUT = 'inset(0% -150% 100% -150%)';
const OPEN = 'inset(0% -150% -10% -150%)';

/**
 * What a button opens: uncovered from its top edge as it fades in, and covered again, quicker, as it goes. While it goes
 * it takes no room, so what is below can set off at once: the stylesheet (`.unfold`) lifts it out of the flow right
 * where it stands, with nothing measured. (Motion's `popLayout` measures instead, and lands a few pixels off far down a
 * page.) At rest nothing is clipped. With less motion it only fades.
 */
export default function Unfold({ open, id, children }: { open: boolean; id?: string; children: ReactNode }) {
  return (
    <div className="unfold">
      <AnimatePresence initial={false}>
        {open && (
          <Unfolded key="unfolded" id={id}>
            {children}
          </Unfolded>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Once it is on its way out it takes no clicks, keys or focus. */
function Unfolded({ id, children }: { id?: string; children: ReactNode }) {
  const present = useIsPresent();
  const still = useReducedMotion();
  return (
    <m.div
      id={id}
      className={`unfold__content${present ? '' : ' unfold__content--leaving'}`}
      inert={!present}
      aria-hidden={present ? undefined : true}
      initial={still ? { opacity: 0 } : { opacity: 0, clipPath: SHUT }}
      animate={{ opacity: 1, ...(still ? null : { clipPath: OPEN, transitionEnd: { clipPath: 'none' } }) }}
      exit={{ opacity: 0, ...(still ? null : { clipPath: [OPEN, SHUT] }), transition: LEAVE }}
      transition={MOVE}
    >
      {children}
    </m.div>
  );
}
