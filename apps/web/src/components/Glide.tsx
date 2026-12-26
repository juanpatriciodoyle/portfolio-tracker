import * as m from 'motion/react-m';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { GlideContext, useGlide } from '../hooks/useGlide';
import { MOVE } from '../lib/motionTokens';

/** One "glide now" for everything on the screen that a change can push. */
export function GlideProvider({ children }: { children: ReactNode }) {
  const [asked, setAsked] = useState(0);
  const [done, setDone] = useState(0);
  const glide = useCallback(() => setAsked((count) => count + 1), []);
  const gliding = asked !== done;

  // By the next frame Motion has measured what moved and set it off. Ending the glide there, whether or not anything had
  // to move, leaves whatever shifts later to do so at once.
  useEffect(() => {
    if (asked === done) return;
    const frame = requestAnimationFrame(() => setDone(asked));
    return () => cancelAnimationFrame(frame);
  }, [asked, done]);

  const value = useMemo(() => ({ glide, gliding, asked }), [glide, gliding, asked]);
  return <GlideContext.Provider value={value}>{children}</GlideContext.Provider>;
}

/** Something a change next to it can push (the foot of a table, the panel under another): in a glide it travels there. */
export function Glides({ className, children }: { className?: string; children: ReactNode }) {
  const { asked } = useGlide();
  return (
    <m.div className={className} layout="position" layoutDependency={asked} transition={{ layout: MOVE }}>
      {children}
    </m.div>
  );
}
