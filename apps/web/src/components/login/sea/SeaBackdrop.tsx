import { lazy, Suspense, useState } from 'react';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { ROOM_TO_SAIL_QUERY } from '../../../lib/breakpoints';
import { litPath } from '../../../lib/sea/moon';
import { REDUCED_MOTION_QUERY } from '../../../lib/prefersReducedMotion';
import type { SeaScreen } from './SeaGame';
import still from './still.webp';
import './still.css';
import { tonight } from './tonight';

/**
 * The game and its 3D engine: fetched only where it can be played. The clay its people are made of comes with it, so
 * that it is there before the stage is built.
 */
const SeaGame = lazy(async () => {
  const [game, { loadClay }] = await Promise.all([import('./SeaGame'), import('./models/clay')]);
  await loadClay();
  return game;
});

function canDraw3d(): boolean {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}

/** The picture was taken without its moon: tonight's is drawn over it. */
function Still() {
  const [moon] = useState(tonight);
  return (
    <div className="sea-still" aria-hidden="true" style={{ backgroundImage: `url(${still})` }}>
      <svg className="sea-still__moon" viewBox="-26 -26 52 52">
        <circle r="25" className="sea-still__moon-dark" />
        <path d={litPath(moon.lit, 25)} className="sea-still__moon-lit" transform={`scale(${moon.side} 1)`} />
        {/* The dark plains of its face. */}
        <g className="sea-still__moon-seas">
          <circle cx="-7" cy="-9" r="7" />
          <circle cx="5" cy="-3" r="5.5" />
          <circle cx="-3" cy="8" r="4" />
          <circle cx="10" cy="11" r="3" />
        </g>
      </svg>
    </div>
  );
}

/**
 * The background on trial: a night sea with a game in it. A father and his twin daughters sail to light the lighthouse
 * while their mother waits at home. It is the same invented scene for everyone: nobody has signed in yet, so it knows
 * nothing of them. On a phone or a small window, with less motion asked for or without 3D, it is a picture of it.
 */
export default function SeaBackdrop({ onScreen }: { onScreen?: (screen: SeaScreen) => void }) {
  const room = useMediaQuery(ROOM_TO_SAIL_QUERY);
  const calm = useMediaQuery(REDUCED_MOTION_QUERY);
  const [able] = useState(canDraw3d);
  if (!room || calm || !able) return <Still />;
  return (
    <Suspense fallback={<Still />}>
      <SeaGame onScreen={onScreen} />
    </Suspense>
  );
}
