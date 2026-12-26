/**
 * The keys and mouse moves that answer whatever has just appeared, drawn on the thing itself the first time: there are no
 * words. Its place is set each frame from outside.
 */
import { Anchor, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Cog, Flashlight, Hourglass, Mouse, MoveHorizontal } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import type { Cue } from '../../../lib/sea/cueState';

const space = <kbd className="sea-hints__space" />;
const pressed = <Mouse size={20} className="sea-hints__pressed" />;
const up = <kbd><ArrowUp size={14} /></kbd>;
const down = <kbd><ArrowDown size={14} /></kbd>;
const across = (
  <>
    <kbd><ArrowLeft size={14} /></kbd>
    <kbd><ArrowRight size={14} /></kbd>
  </>
);
/** A flick of the mouse, up or down. */
const flick = (way: 'up' | 'down') => (
  <span className="sea-hints__pair">
    <Mouse size={20} />
    {way === 'up' ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
  </span>
);
const light = (
  <>
    {space}
    {pressed}
    <Flashlight size={18} />
  </>
);
const wait = <Hourglass size={18} />;
const stop = <Anchor size={18} />;
/** A lock: choose and turn with the arrows, or click. */
const turn = (
  <>
    {across}
    {up}
    {down}
    {pressed}
  </>
);

const KEYS: Record<Cue, ReactNode> = {
  hop: <>{up}{flick('up')}</>,
  crack: <>{up}{flick('up')}</>,
  wave: <>{up}{flick('up')}{down}{flick('down')}</>,
  light,
  arm: light,
  eye: light,
  orca: <>{light}{across}</>,
  jelly: <>{light}{wait}</>,
  rock: wait,
  spout: wait,
  dog: stop,
  turtle: <>{stop}{light}</>,
  fisher: light,
  shutters: turn,
  gears: (
    <>
      {turn}
      <Cog size={18} />
    </>
  ),
  candles: (
    <>
      {across}
      {up}
      {down}
      <Mouse size={20} className="sea-hints__pressed" />
      <MoveHorizontal size={16} />
    </>
  ),
};

export function CueKeys({ cue, ref }: { cue: Cue; ref: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} className="sea-cue" aria-hidden="true" data-cue={cue}>
      <div className="sea-hints__row">{KEYS[cue]}</div>
    </div>
  );
}
