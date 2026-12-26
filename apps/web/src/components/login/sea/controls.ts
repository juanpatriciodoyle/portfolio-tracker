/**
 * Keyboard and mouse, turned into what the rules understand. Arrows or A and D sail, up hops, down lowers the sail and
 * Space holds the light; with the mouse the boat follows the pointer, a flick up hops, a flick down lowers the sail and
 * the button holds the light. Before a lock, left and right choose a piece, up and down turn it, and a click turns the piece under it.
 */
import { NO_INPUT, type Input } from '../../../lib/sea/world';

export interface Controls {
  /** What is asked for on one step. Taps and flicks are handed out once. */
  read(toWorld: (x: number, y: number) => { x: number; y: number }): Input;
  /** Where on the screen the button was pressed since last asked, if it was. */
  clicked(): { x: number; y: number } | null;
  /** Where the pointer is while its button is held, if it is. */
  holding(): { x: number; y: number } | null;
  /** Which was used last to play: a key of the game, or the pointer. */
  steering(): 'keys' | 'pointer';
  /** Forgets whatever is held: after leaving, nothing stays pressed. */
  release(): void;
  dispose(): void;
}

export interface ControlEvents {
  playing: () => boolean;
  /** The night has ended, in the dawn or back on the beach, and waits to be played again. */
  over: () => boolean;
  /** A click or a game key while the game waits for one. True if that started it. */
  onStart: () => boolean;
  onLeave: () => void;
  /** M, while playing: the sound off or on. */
  onMute: () => void;
  /** The pointer is on a button or in the sign-in card: not for the game. */
  ignores: (target: EventTarget | null) => boolean;
}

const KEYS: Record<string, 'left' | 'right' | 'up' | 'down' | 'light'> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  Space: 'light',
};

/**
 * A flick: this far, this fast, and much more up than across, within this many milliseconds. One the other way soon
 * after is only the hand coming back, and does not count.
 */
const FLICK = { distance: 56, speed: 0.9, window: 90, rest: 300, back: 700 } as const;
const LOWERED_MS = 1400;

export function createControls(events: ControlEvents): Controls {
  const held = new Set<string>();
  let hop = false;
  let press = false;
  let button = false;
  let mouse: { x: number; y: number } | null = null;
  let steering: 'keys' | 'pointer' = 'keys';
  let lowerUntil = 0;
  let flickedAt = Number.NEGATIVE_INFINITY;
  let flickedUp = false;
  let trail: { at: number; x: number; y: number }[] = [];
  let choose: Input['choose'] = 0;
  let twist: Input['twist'] = 0;
  let click: { x: number; y: number } | null = null;

  const release = () => {
    held.clear();
    hop = press = button = false;
    choose = twist = 0;
    click = null;
    lowerUntil = 0;
    trail = [];
  };

  const keydown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.code === 'Escape') {
      events.onLeave();
      return;
    }
    // What is typed in a field, or pressed on the clue's board, is for them.
    if (event.target instanceof Element && event.target.closest('input, textarea, select, .sea-board')) return;
    if (event.code === 'KeyM' && events.playing()) {
      if (!event.repeat) events.onMute();
      return;
    }
    const action = KEYS[event.code];
    if (!action) return;
    if (!events.playing() || events.over()) {
      if (events.ignores(event.target) || event.repeat || !events.onStart()) return;
    }
    event.preventDefault();
    if (!event.repeat) {
      if (action === 'up') hop = true;
      if (action === 'light') press = true;
      if (action === 'left' || action === 'right') choose = action === 'left' ? -1 : 1;
      if (action === 'up' || action === 'down') twist = action === 'up' ? 1 : -1;
    }
    held.add(event.code);
    steering = 'keys';
  };
  const keyup = (event: KeyboardEvent) => void held.delete(event.code);

  const move = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    const before = mouse;
    mouse = { x: event.clientX, y: event.clientY };
    if (before && Math.hypot(mouse.x - before.x, mouse.y - before.y) > 2) steering = 'pointer';
    if (!events.playing()) return;
    const now = event.timeStamp;
    trail = [...trail.filter((point) => now - point.at <= FLICK.window), { at: now, x: mouse.x, y: mouse.y }];
    const first = trail[0]!;
    const [dx, dy, took] = [mouse.x - first.x, mouse.y - first.y, now - first.at];
    if (now - flickedAt < FLICK.rest || took < 12 || Math.abs(dy) < FLICK.distance || Math.abs(dy) < Math.abs(dx) * 1.6 || Math.abs(dy) / took < FLICK.speed) return;
    const upwards = dy < 0;
    trail = [];
    if (upwards !== flickedUp && now - flickedAt < FLICK.back) return;
    flickedAt = now;
    flickedUp = upwards;
    if (upwards) {
      hop = true;
      lowerUntil = 0;
    } else lowerUntil = performance.now() + LOWERED_MS;
  };

  const down = (event: PointerEvent) => {
    if (event.button !== 0 || event.pointerType === 'touch' || events.ignores(event.target)) return;
    if ((!events.playing() || events.over()) && !events.onStart()) return;
    mouse = { x: event.clientX, y: event.clientY };
    click = mouse;
    button = true;
    press = true;
    steering = 'pointer';
  };
  const up = () => void (button = false);

  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('pointermove', move, { passive: true });
  window.addEventListener('pointerdown', down);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  window.addEventListener('blur', release);

  const pressed = (action: string) => [...held].some((code) => KEYS[code] === action);

  return {
    read(toWorld) {
      if (!events.playing()) return NO_INPUT;
      const drive = ((pressed('right') ? 1 : 0) - (pressed('left') ? 1 : 0)) as -1 | 0 | 1;
      const at = steering === 'pointer' && mouse ? toWorld(mouse.x, mouse.y) : null;
      const input: Input = {
        ...NO_INPUT,
        drive,
        target: drive === 0 && at ? at.x : null,
        hop,
        press,
        lower: pressed('down') || performance.now() < lowerUntil,
        light: pressed('light') || button,
        aim: at,
        choose,
        twist,
      };
      hop = press = false;
      choose = twist = 0;
      return input;
    },
    clicked() {
      const where = click;
      click = null;
      return where;
    },
    holding: () => (button ? mouse : null),
    steering: () => steering,
    release,
    dispose() {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('blur', release);
    },
  };
}
