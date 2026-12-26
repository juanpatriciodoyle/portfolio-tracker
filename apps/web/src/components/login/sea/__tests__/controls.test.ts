import { afterEach, describe, expect, it, vi } from 'vitest';
import { createControls } from '../controls';

/** The controls of a game being played, with whatever is on the page. */
function playing() {
  return createControls({ playing: () => true, over: () => false, onStart: () => true, onLeave: vi.fn(), onMute: vi.fn(), ignores: () => false });
}
const flat = (x: number, y: number) => ({ x, y });

/** A pointer event at a time of our choosing, in pixels and milliseconds. */
function move(at: number, y: number, x = 500) {
  const event = new PointerEvent('pointermove', { clientX: x, clientY: y, pointerType: 'mouse' });
  Object.defineProperty(event, 'timeStamp', { value: at });
  window.dispatchEvent(event);
}
/** A quick stroke of the mouse from one height to another. */
function stroke(at: number, from: number, to: number) {
  for (let i = 0; i <= 5; i += 1) move(at + i * 8, from + ((to - from) * i) / 5);
}

const open: { dispose: () => void }[] = [];
const controls = () => {
  const made = playing();
  open.push(made);
  return made;
};
afterEach(() => open.splice(0).forEach((each) => each.dispose()));

describe('the mouse', () => {
  it('hops on a flick up, once', () => {
    const input = controls();
    stroke(1000, 600, 500);
    expect(input.read(flat).hop).toBe(true);
    expect(input.read(flat).hop).toBe(false);
  });

  it('does not take the hand coming back as a flick down', () => {
    const input = controls();
    stroke(1000, 600, 500);
    input.read(flat);
    stroke(1350, 500, 600);
    expect(input.read(flat).lower).toBe(false);
  });

  it('lowers the sail on a flick down of its own', () => {
    const input = controls();
    stroke(5000, 500, 600);
    const read = input.read(flat);
    expect(read.lower).toBe(true);
    expect(read.hop).toBe(false);
  });

  it('takes a slow or sideways move as steering only', () => {
    const input = controls();
    for (let i = 0; i <= 10; i += 1) move(1000 + i * 40, 600 - i * 8);
    stroke(3000, 600, 580);
    for (let i = 0; i <= 5; i += 1) move(4000 + i * 8, 600 - i * 14, 500 + i * 40);
    const read = input.read(flat);
    expect([read.hop, read.lower]).toEqual([false, false]);
    expect(read.target).toBe(700);
  });

  it('holds the light while the button is down, and counts each press once', () => {
    const input = controls();
    window.dispatchEvent(new PointerEvent('pointerdown', { button: 0, pointerType: 'mouse', clientX: 40, clientY: 50 }));
    expect(input.read(flat)).toMatchObject({ light: true, press: true, aim: { x: 40, y: 50 } });
    expect(input.read(flat)).toMatchObject({ light: true, press: false });
    window.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'mouse' }));
    expect(input.read(flat).light).toBe(false);
  });
});

describe('the keys', () => {
  const key = (type: 'keydown' | 'keyup', code: string) => window.dispatchEvent(new KeyboardEvent(type, { code, cancelable: true }));

  it('sails, hops, lowers and shines with arrows, WASD and Space', () => {
    const input = controls();
    for (const code of ['KeyA', 'KeyS', 'KeyW', 'Space']) key('keydown', code);
    expect(input.read(flat)).toMatchObject({ drive: -1, lower: true, hop: true, light: true, press: true, target: null });
    for (const code of ['KeyA', 'KeyS', 'KeyW', 'Space']) key('keyup', code);
    key('keydown', 'ArrowRight');
    expect(input.read(flat)).toMatchObject({ drive: 1, lower: false, hop: false, light: false });
  });

  it('forgets whatever is held when the window loses the keyboard', () => {
    const input = controls();
    key('keydown', 'ArrowRight');
    window.dispatchEvent(new Event('blur'));
    expect(input.read(flat).drive).toBe(0);
  });
});

describe('which was used last', () => {
  it('is the keys after a key of the game, and the pointer once it moves or presses', () => {
    const input = controls();
    move(1000, 300);
    move(1040, 300, 540);
    expect(input.steering()).toBe('pointer');
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', cancelable: true }));
    expect(input.steering()).toBe('keys');
    // A tremor is not a move.
    move(1080, 300, 541);
    expect(input.steering()).toBe('keys');
    move(1120, 300, 560);
    expect(input.steering()).toBe('pointer');
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true }));
    window.dispatchEvent(new PointerEvent('pointerdown', { button: 0, pointerType: 'mouse', clientX: 560, clientY: 300 }));
    expect(input.steering()).toBe('pointer');
  });
});
