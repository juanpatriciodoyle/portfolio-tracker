import '@testing-library/jest-dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AWAY_MS } from '../../hooks/useAway';
import { DWELL_MS } from '../../hooks/useHover';
import { ROOM_TO_SAIL_QUERY } from '../../lib/breakpoints';
import { project, restFrame } from '../../lib/sea/camera';
import { seeded } from '../../lib/sea/__tests__/players';
import { LIVES, PLACES } from '../../lib/sea/world';
import { REDUCED_MOTION_QUERY } from '../../lib/prefersReducedMotion';
import { createMemoryStorage } from '../../test/memoryStorage';
import SeaBackdrop from '../login/sea/SeaBackdrop';

// The game's two frame loops, stepped by hand. The pointer's own tracking (inside motion-plus) keeps the real one.
type Loop = (frame: { delta: number }) => void;
const loops = vi.hoisted(() => ({ running: new Set<(frame: { delta: number }) => void>() }));
vi.mock('motion/react', async (original) => {
  const actual = await original<typeof import('motion/react')>();
  const add = (loop: Loop) => {
    loops.running.add(loop);
    return loop;
  };
  return { ...actual, frame: { ...actual.frame, update: add, render: add }, cancelFrame: (loop: Loop) => void loops.running.delete(loop) };
});

/** No 3D here: a stage that only remembers what it was handed. */
const stage = vi.hoisted(() => ({ made: 0, gone: 0, pictures: 0, last: null as null | { boat: { x: number } } }));
vi.mock('../login/sea/stage', () => ({
  createStage: () => {
    stage.made += 1;
    return {
      resize: () => undefined,
      burst: () => undefined,
      quality: () => undefined,
      draw: (pose: { boat: { x: number } }) => {
        stage.pictures += 1;
        stage.last = pose;
        return true;
      },
      dispose: () => void (stage.gone += 1),
    };
  },
}));

/** The clay the people are made of: fetched with the game. A test can keep it on the way. */
const clay = vi.hoisted(() => ({ arrived: Promise.resolve() }));
vi.mock('../login/sea/models/clay', () => ({ loadClay: () => clay.arrived }));

/** A screen for which exactly these media queries match. */
const screenWith = (...matching: string[]) =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: matching.includes(query), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
const can3d = (able: boolean) => vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => (able ? {} : null)) as never);

/** Runs that many frames of the game. */
const play = (frames: number) =>
  act(() => {
    for (let i = 0; i < frames; i += 1) [...loops.running].forEach((loop) => loop({ delta: 16 }));
  });
const wait = (ms: number) => act(() => new Promise((done) => setTimeout(done, ms)));

/** The game, loaded and drawing, with the screens it has announced. */
async function open() {
  const screens: string[] = [];
  const view = render(
    <>
      <div className="login__card">
        <button type="button">Sign in</button>
      </div>
      <SeaBackdrop onScreen={(next) => screens.push(next)} />
    </>,
  );
  // The scene is loaded on demand, and the first load can be slow on a busy machine.
  await waitFor(() => expect(view.container.querySelector('canvas')).not.toBeNull(), { timeout: 5000 });
  play(5);
  return { ...view, screens, screen: () => screens[screens.length - 1] };
}

const invite = () => screen.getByRole('button', { name: /night sea game/i });
const back = () => screen.queryByRole('button', { name: 'Back to sign in' });
const key = (code: string, target: Element | Window = window) => fireEvent.keyDown(target, { code });

/** Moves the mouse to where something stands while the login is at rest. */
async function pointAt(x: number, y: number) {
  const size = { width: window.innerWidth, height: window.innerHeight, bottom: window.innerHeight * 0.7 };
  const at = project(restFrame(size), size, x, y);
  fireEvent.pointerMove(document.body, { clientX: at.sx, clientY: at.sy, pointerType: 'mouse' });
  await wait(80);
}

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
  loops.running.clear();
  Object.assign(stage, { made: 0, gone: 0, pictures: 0, last: null });
  screenWith(ROOM_TO_SAIL_QUERY, '(pointer: fine)');
  can3d(true);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('where it cannot be played', () => {
  it.each([
    ['on a small window or a phone', () => screenWith()],
    ['when less motion is asked for', () => screenWith(ROOM_TO_SAIL_QUERY, REDUCED_MOTION_QUERY)],
    ['without 3D', () => void can3d(false)],
  ])('is a picture %s, and never loads the game', async (_when, arrange) => {
    arrange();
    const { container } = render(<SeaBackdrop />);
    await wait(50);
    expect(container.querySelector('.sea-still')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('.sea-still__moon path')?.getAttribute('d')).toMatch(/^M 0 -25 A/);
    expect(container.querySelector('canvas')).toBeNull();
    expect(stage.made).toBe(0);
  });
});

// First of the game's tests: it is loaded once, and this is the load.
describe('the game on its way', () => {
  it('stays a picture until the clay has arrived, and builds no stage before', async () => {
    let arrive = () => {};
    clay.arrived = new Promise((done) => (arrive = done));
    const { container } = render(<SeaBackdrop />);
    await wait(500);
    expect(container.querySelector('.sea-still')).not.toBeNull();
    expect(stage.made).toBe(0);
    await act(async () => arrive());
    await waitFor(() => expect(container.querySelector('canvas')).not.toBeNull(), { timeout: 5000 });
    expect(stage.made).toBe(1);
  });
});

describe('the game', () => {
  it('waits for an invitation: keys alone do nothing to the sign-in', async () => {
    const game = await open();
    expect(game.screen()).toBe('rest');
    expect(key('Space')).toBe(true);
    expect(game.screen()).toBe('rest');
    expect(back()).toBeNull();
  });

  it('is invited from the keyboard, shows the keys without a word, and starts with a game key', async () => {
    const game = await open();
    act(() => invite().focus());
    expect(game.screen()).toBe('invited');
    const hints = game.container.querySelector('.sea-hints')!;
    expect(hints).toHaveAttribute('aria-hidden', 'true');
    expect(hints.textContent).toBe('');

    key('ArrowRight');
    expect(game.screen()).toBe('playing');
    expect(back()).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /night sea game/i })).toBeNull();
  });

  it.each(['ArrowRight', 'KeyD', 'Space'])('starts on %s pressed with the game’s own button in focus', async (code) => {
    const game = await open();
    act(() => invite().focus());
    key(code, invite());
    expect(game.screen()).toBe('playing');
  });

  it('sails while a key is held, and waits where it was left', async () => {
    const game = await open();
    act(() => invite().focus());
    key('ArrowRight');
    play(120);
    const far = stage.last!.boat.x;
    expect(far).toBeGreaterThan(8);

    key('Escape');
    expect(game.screen()).toBe('rest');
    play(120);
    expect(stage.last!.boat.x).toBeCloseTo(far, 0);

    act(() => invite().focus());
    fireEvent.click(invite());
    expect(game.screen()).toBe('playing');
    expect(stage.last!.boat.x).toBeGreaterThan(8);
  });

  it('gives the window back by its button, and when the tab is hidden', async () => {
    const game = await open();
    act(() => invite().focus());
    key('Space');
    fireEvent.click(back()!);
    expect(game.screen()).toBe('rest');

    act(() => invite().focus());
    key('Space');
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    fireEvent(document, new Event('visibilitychange'));
    expect(game.screen()).toBe('rest');
  });

  it('is invited by resting the mouse on home, started by a click, and put down when the mouse stays away', async () => {
    const game = await open();
    await pointAt(PLACES.house, 2.5);
    await wait(DWELL_MS + 50);
    expect(game.screen()).toBe('invited');

    fireEvent.pointerMove(document.body, { clientX: 5, clientY: 5, pointerType: 'mouse' });
    await wait(AWAY_MS + 200);
    expect(game.screen()).toBe('rest');

    await pointAt(PLACES.mooring, 1.2);
    await wait(DWELL_MS + 50);
    fireEvent.pointerDown(game.container.querySelector('canvas')!, { button: 0, pointerType: 'mouse' });
    expect(game.screen()).toBe('playing');
  }, 10000);

  it('shows the father’s lives as hearts, and puts one out at each bite', async () => {
    // The same sea every time, so that a shark is sure to find them.
    vi.spyOn(Math, 'random').mockImplementation(seeded(2));
    const game = await open();
    const hearts = () => [...game.container.querySelectorAll('.sea-lives__heart')];
    const lost = () => hearts().filter((heart) => heart.hasAttribute('data-lost')).length;
    expect(hearts()).toHaveLength(0);

    act(() => invite().focus());
    key('ArrowRight');
    expect(hearts()).toHaveLength(LIVES);
    expect(lost()).toBe(0);
    // Sailing straight out without a hop or a light, sooner or later one of them bites.
    for (let i = 0; i < 40 && lost() === 0; i += 1) play(60);
    expect(lost()).toBeGreaterThan(0);
  }, 20000);

  it('never takes a click or a key meant for the sign-in', async () => {
    const game = await open();
    act(() => invite().focus());
    const signIn = screen.getByRole('button', { name: 'Sign in' });
    fireEvent.pointerDown(signIn, { button: 0, pointerType: 'mouse' });
    key('Space', signIn);
    expect(game.screen()).not.toBe('playing');
  });

  it('draws every frame without rendering again, and stops for good when it leaves', async () => {
    const game = await open();
    const drawn = stage.pictures;
    play(60);
    expect(stage.pictures).toBeGreaterThan(drawn);
    game.unmount();
    expect(stage.gone).toBe(1);
    expect(loops.running.size).toBe(0);
    expect(game.screen()).toBe('rest');
  });
});
