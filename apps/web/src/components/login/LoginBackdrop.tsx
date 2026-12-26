import * as m from 'motion/react-m';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useLayer, usePointerDrift } from '../../hooks/usePointerDrift';
import { REDUCED_MOTION_QUERY } from '../../lib/prefersReducedMotion';

/** A mouse or trackpad: a finger has no resting position for the scene to follow. */
const FINE_POINTER_QUERY = '(pointer: fine)';
/** How far each layer travels at the edge of the screen, in pixels: the further back, the less. */
const DEPTH = { far: 10, middle: 24, near: 48 };

/**
 * The scene behind the way in: a grid far off, a portfolio's line in the middle distance and a few pieces of the app up
 * close. They carry shapes only, never amounts: nothing here is anyone's money. Decoration, so it is hidden from
 * assistive technology and never takes a click.
 */
export default function LoginBackdrop() {
  const mouse = useMediaQuery(FINE_POINTER_QUERY);
  const calm = useMediaQuery(REDUCED_MOTION_QUERY);
  const [x, y] = usePointerDrift(mouse && !calm);
  const far = useLayer(x, y, DEPTH.far);
  const middle = useLayer(x, y, DEPTH.middle);
  const near = useLayer(x, y, DEPTH.near);

  return (
    <div className="login-backdrop" aria-hidden="true">
      <m.div className="login-backdrop__layer login-backdrop__grid" style={far} />

      <m.div className="login-backdrop__layer" style={middle}>
        <svg className="login-backdrop__chart" viewBox="0 0 1200 420" preserveAspectRatio="none">
          <defs>
            <linearGradient id="login-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--chart-area-portfolio)" />
              <stop offset="1" stopColor="var(--chart-area-portfolio)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path className="login-backdrop__area" fill="url(#login-area)" d="M0 372 L90 352 L150 362 L230 318 L300 330 L380 286 L450 296 L540 232 L610 252 L690 214 L760 224 L850 156 L920 178 L1010 118 L1080 132 L1200 62 L1200 420 L0 420 Z" />
          <path className="login-backdrop__line" d="M0 372 L90 352 L150 362 L230 318 L300 330 L380 286 L450 296 L540 232 L610 252 L690 214 L760 224 L850 156 L920 178 L1010 118 L1080 132 L1200 62" />
          <path className="login-backdrop__benchmark" d="M0 378 L120 356 L260 340 L400 312 L520 270 L660 244 L800 208 L940 172 L1060 148 L1200 112" />
        </svg>
      </m.div>

      <m.div className="login-backdrop__layer" style={near}>
        <div className="login-piece login-piece--bars surface-lit">
          <span className="login-piece__bar" />
          <span className="login-piece__bar" />
          <span className="login-piece__bar" />
          <span className="login-piece__bar" />
        </div>
        <div className="login-piece login-piece--ring surface-lit">
          <span className="login-piece__ring" />
        </div>
        <div className="login-piece login-piece--spark surface-lit">
          <span className="login-piece__text" />
          <svg viewBox="0 0 120 40" preserveAspectRatio="none">
            <path d="M0 32 L18 28 L32 33 L50 18 L66 23 L84 10 L100 14 L120 3" />
          </svg>
        </div>
        <div className="login-piece login-piece--goal surface-lit">
          <span className="login-piece__text" />
          <span className="login-piece__track">
            <span />
          </span>
        </div>
      </m.div>
    </div>
  );
}
