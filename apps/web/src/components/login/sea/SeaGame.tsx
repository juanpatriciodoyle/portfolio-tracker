/**
 * The night itself, over the whole window. The rules step 120 times a second on Motion's frame loop and each frame is
 * drawn between the last two steps; React renders only when the screen changes, never per frame. In Spanish the day's
 * críptico is asked for once the boat has left, and shown on its board at the lighthouse.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronsDown, ChevronsUp, Crosshair, Flashlight, Heart, Mouse, MoveHorizontal, Play, RotateCcw, RotateCw, Sailboat, Waves, Zap } from 'lucide-react';
import { cancelFrame, frame } from 'motion/react';
import { useAway } from '../../../hooks/useAway';
import { useHover } from '../../../hooks/useHover';
import { useLoginRoom } from '../../../hooks/useLoginRoom';
import { useQuietZone } from '../../../hooks/useQuietZone';
import type { Criptico } from '../../../contracts/criptico';
import { useTranslation } from '../../../i18n/useTranslation';
import { cripticoSolved, dayCriptico } from '../../../lib/cripticoClient';
import { thingAt, unproject, unprojectAt, type View } from '../../../lib/sea/camera';
import { newLook, settle, stepLook } from '../../../lib/sea/look';
import { clamp, towards } from '../../../lib/sea/math';
import { NIGHT_KEY, readNight } from '../../../lib/sea/nights';
import { capture, mix, newPose, type Pose } from '../../../lib/sea/pose';
import { DIVE } from '../../../lib/sea/diver';
import { judge, newQuality } from '../../../lib/sea/quality';
import { startNight, stepWorld } from '../../../lib/sea/step';
import { PANEL, panelY, pieceAt } from '../../../lib/sea/tower';
import { groundAt, LIVES, newWorld, NO_INPUT, PLACES, playable, STEP, type Input, type World } from '../../../lib/sea/world';
import { createControls } from './controls';
import { CripticoBoard } from './CripticoBoard';
import { createStage, type Marks } from './stage';
import { tonight } from './tonight';
import './sea.css';

export type SeaScreen = 'rest' | 'invited' | 'playing';

/** Where keys and clicks are not for the game. Its own button is: a key pressed on it starts the night. */
const NOT_FOR_THE_GAME = '.login__card, .login__language, .sea-board, button:not(.sea-ui__invite), a, input, select, textarea';
/** How long a last-instant flash slows the world down, and by how much. */
const SLOW = { seconds: 0.55, pace: 0.4 };

function kept(): string | null {
  try {
    return localStorage.getItem(NIGHT_KEY);
  } catch {
    return null;
  }
}

function keep(night: number): void {
  try {
    localStorage.setItem(NIGHT_KEY, String(night));
  } catch {
    // Blocked storage: the night reached lasts until the page is left.
  }
}

/** The keys and the mouse, drawn: there are no words in the scene. */
function Hints() {
  return (
    <div className="sea-hints" aria-hidden="true">
      <div className="sea-hints__row">
        <span className="sea-hints__pair">
          <kbd><ArrowLeft size={14} /></kbd>
          <kbd><ArrowRight size={14} /></kbd>
          <Sailboat size={18} />
        </span>
        <span className="sea-hints__pair">
          <kbd><ArrowUp size={14} /></kbd>
          <ChevronsUp size={18} />
        </span>
        <span className="sea-hints__pair">
          <kbd><ArrowDown size={14} /></kbd>
          <ChevronsDown size={18} />
        </span>
        <span className="sea-hints__pair">
          <kbd className="sea-hints__space" />
          <Flashlight size={18} />
        </span>
      </div>
      <div className="sea-hints__row">
        <span className="sea-hints__pair">
          <Mouse size={20} />
          <MoveHorizontal size={16} />
          <Sailboat size={18} />
        </span>
        <span className="sea-hints__pair">
          <Mouse size={20} />
          <ArrowUp size={14} />
          <ChevronsUp size={18} />
        </span>
        <span className="sea-hints__pair">
          <Mouse size={20} />
          <ArrowDown size={14} />
          <ChevronsDown size={18} />
        </span>
        <span className="sea-hints__pair">
          <Mouse size={20} className="sea-hints__pressed" />
          <Flashlight size={18} />
        </span>
      </div>
    </div>
  );
}

/** The keys before a lock: choose a piece and turn it, or click it. */
function LockHints() {
  return (
    <div className="sea-hints" aria-hidden="true">
      <div className="sea-hints__row">
        <span className="sea-hints__pair">
          <kbd><ArrowLeft size={14} /></kbd>
          <kbd><ArrowRight size={14} /></kbd>
          <Crosshair size={18} />
        </span>
        <span className="sea-hints__pair">
          <kbd><ArrowUp size={14} /></kbd>
          <kbd><ArrowDown size={14} /></kbd>
          <RotateCw size={18} />
        </span>
        <span className="sea-hints__pair">
          <Mouse size={20} className="sea-hints__pressed" />
          <RotateCw size={18} />
        </span>
      </div>
    </div>
  );
}

/** The keys under the water: swim, kick away and hold the torch. */
function DiveHints() {
  return (
    <div className="sea-hints" aria-hidden="true">
      <div className="sea-hints__row">
        <span className="sea-hints__pair">
          <kbd><ArrowLeft size={14} /></kbd>
          <kbd><ArrowUp size={14} /></kbd>
          <kbd><ArrowDown size={14} /></kbd>
          <kbd><ArrowRight size={14} /></kbd>
          <Waves size={18} />
        </span>
        <span className="sea-hints__pair">
          <kbd><ArrowUp size={14} /></kbd>
          <Zap size={18} />
        </span>
        <span className="sea-hints__pair">
          <kbd className="sea-hints__space" />
          <Flashlight size={18} />
        </span>
        <span className="sea-hints__pair">
          <Mouse size={20} />
          <Waves size={18} />
        </span>
      </div>
    </div>
  );
}

interface Running {
  world: World;
  drawn: Pose;
  start: () => boolean;
  leave: () => void;
  /** The word of the day was found, with that many helps. */
  solve: (id: string, helps: number) => void;
}

export default function SeaGame({ onScreen }: { onScreen?: (screen: SeaScreen) => void }) {
  const { t, locale } = useTranslation();
  const spanish = useRef(locale === 'es-AR');
  const [screen, setScreenState] = useState<SeaScreen>('rest');
  /** The clue on its board, and whether a lock is before him. */
  const [board, setBoard] = useState<Criptico | null>(null);
  const [locked, setLocked] = useState(false);
  /** He is under the water. */
  const [diving, setDiving] = useState(false);
  /** The night has ended and waits to be played again. */
  const [again, setAgain] = useState(false);
  /** The father's lives left on this trip. */
  const [lives, setLives] = useState(LIVES);
  const [focused, setFocused] = useState(false);
  const screenRef = useRef<SeaScreen>('rest');
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ width: window.innerWidth, height: window.innerHeight, bottom: window.innerHeight * 0.7 });
  const running = useRef<Running | null>(null);
  const quiet = useQuietZone();
  const quietRef = useRef(quiet);

  const setScreen = useCallback((next: SeaScreen) => {
    screenRef.current = next;
    setScreenState(next);
  }, []);

  const report = useRef(onScreen);
  useEffect(() => {
    report.current = onScreen;
    quietRef.current = quiet;
    spanish.current = locale === 'es-AR';
  });
  useEffect(() => {
    report.current?.(screen);
  }, [screen]);
  useEffect(() => () => report.current?.('rest'), []);

  useLoginRoom((bottom) => {
    view.current.bottom = bottom || view.current.height * 0.7;
  });

  useEffect(() => {
    const element = canvas.current!;
    const stage = createStage(element);
    const world = newWorld(readNight(kept()));
    const look = newLook(tonight());
    const quality = newQuality();
    let previous = newPose();
    let next = newPose();
    const drawn = newPose();
    let owed = 0;
    let calm = 1;
    let pace = 1;
    let slowFor = 0;
    let seen = 0;
    let over = false;
    let hearts = LIVES;
    // Today's word: not yet asked for, on its way, or here (null when there is none).
    let asked: 'no' | 'waiting' | 'answered' = 'no';
    let clue: Criptico | null = null;
    let solved: Input['solved'] = null;
    let onBoard: Criptico | null = null;
    let atLock = false;
    let below = false;

    const resize = () => {
      view.current.width = element.clientWidth || window.innerWidth;
      view.current.height = element.clientHeight || window.innerHeight;
      stage.resize(view.current);
    };
    resize();

    const ended = () => world.phase === 'morning' || (world.phase === 'ashore' && world.since > 1.2);

    const start = () => {
      if (screenRef.current === 'playing') return ended() && startNight(world);
      if (screenRef.current !== 'invited' || quietRef.current()) return false;
      // A night left half way goes on where it was.
      if (world.phase === 'moored' || ended()) startNight(world);
      setScreen('playing');
      (document.activeElement as HTMLElement | null)?.blur();
      return true;
    };
    const controls = createControls({
      playing: () => screenRef.current === 'playing',
      over: ended,
      onStart: start,
      onLeave: () => leave(),
      ignores: (target) => target instanceof Element && target.closest(NOT_FOR_THE_GAME) !== null,
    });
    const leave = () => {
      if (screenRef.current === 'rest') return;
      controls.release();
      setScreen('rest');
    };
    const solve = (id: string, helps: number) => {
      solved = { helps };
      cripticoSolved(id);
    };
    running.current = { world, drawn, start, leave, solve };

    const toWorld = (x: number, y: number) => unproject(drawn.camera, view.current, x, y);
    /** The piece of the lock under a place on the screen. */
    const pieceUnder = ({ x, y }: { x: number; y: number }): Input['pick'] => {
      const { lock, open } = world.tower;
      if (!lock) return null;
      const at = unprojectAt(drawn.camera, view.current, x, y, PANEL.z + drawn.island.z);
      return pieceAt(lock.kind, at.x - PLACES.lighthouse, at.y - panelY(open));
    };
    const read = (): Input => {
      const input = controls.read(toWorld);
      const click = controls.clicked();
      if (click) input.pick = pieceUnder(click);
      input.word = !spanish.current ? 'none' : asked !== 'answered' ? 'coming' : clue ? 'ready' : 'none';
      input.solved = solved;
      solved = null;
      return input;
    };
    /** The word is asked for once on each trip, when the boat has left. */
    const askForTheWord = () => {
      if (world.phase === 'out' || world.phase === 'lamp') {
        if (asked !== 'no' || !spanish.current) return;
        asked = 'waiting';
        void dayCriptico().then((found) => {
          clue = found;
          asked = 'answered';
        });
      } else if (world.phase !== 'boarding' && world.phase !== 'back') {
        asked = 'no';
      }
    };

    settle(look, world, { view: view.current, playing: false, invited: false }, STEP, Math.random);
    capture(world, look, view.current, groundAt(look.mum.x), next);
    mix(next, next, 1, previous);
    mix(next, next, 1, drawn);

    const update = ({ delta }: { delta: number }) => {
      const seconds = Math.min(delta, 100) / 1000;
      const playing = screenRef.current === 'playing';
      // While someone is signing in, the whole scene eases to a stop.
      calm = towards(calm, !playing && quietRef.current() ? 0 : 1, seconds * 1.6);
      slowFor = Math.max(0, slowFor - seconds);
      pace = towards(pace, slowFor > 0 ? SLOW.pace : 1, seconds * 5);
      owed += seconds * calm * pace;
      while (owed >= STEP) {
        owed -= STEP;
        // Left half way, the night waits; the sea itself goes on.
        if (playing || world.phase === 'moored') {
          const events = stepWorld(world, playing ? read() : NO_INPUT, Math.random);
          if (events.length > 0) {
            stage.burst(events);
            for (const event of events) {
              if (event.type === 'flash') slowFor = SLOW.seconds;
              // The rules have already made the next trip harder.
              if (event.type === 'won') keep(world.night);
            }
          }
        } else world.time += STEP;
        stepLook(look, world, { view: view.current, playing, invited: screenRef.current === 'invited' }, STEP, Math.random);
        [previous, next] = [next, previous];
        capture(world, look, view.current, groundAt(look.mum.x), next);
      }
      const waiting = playing && ended();
      if (waiting !== over) {
        over = waiting;
        setAgain(waiting);
      }
      const left = Math.max(0, LIVES - world.wound.hits);
      if (left !== hearts) {
        hearts = left;
        setLives(left);
      }
      if (playing) askForTheWord();
      // The board comes up as he stands at the foot of the stair; solved, it closes itself.
      const barred = world.phase === 'lamp' && world.tower.bar === 'word' && world.tower.open === 0 && world.tower.climb >= 0;
      const board = !playing || (world.phase !== 'lamp' && world.phase !== 'boarding') ? null : barred ? clue : onBoard;
      if (board !== onBoard) {
        onBoard = board;
        setBoard(board);
      }
      const swimming = playing && world.dive.stage === 'swim';
      if (swimming !== below) {
        below = swimming;
        setDiving(swimming);
      }
      const locked = playing && world.phase === 'lamp' && world.tower.lock !== null;
      if (locked !== atLock) {
        atLock = locked;
        setLocked(locked);
      }
    };

    const marks: Marks = { charge: false, air: null };

    let shown = false;
    const render = ({ delta }: { delta: number }) => {
      if (shown) stage.quality(judge(quality, delta / 1000));
      mix(previous, next, owed / STEP, drawn);
      const passed = clamp(drawn.time - seen, 0, 0.1);
      seen = drawn.time;
      marks.charge = screenRef.current === 'playing' && playable(world.phase) && (drawn.boat.cold > 0.01 || drawn.boat.ring < 0.995);
      marks.air = screenRef.current === 'playing' && (world.dive.stage === 'swim' || world.dive.stage === 'over') ? world.dive.air / DIVE.air : null;
      if (stage.draw(drawn, view.current, passed, marks) && !shown) {
        shown = true;
        element.dataset.drawn = 'true';
      }
    };

    frame.update(update, true);
    frame.render(render, true);

    const hidden = () => document.hidden && leave();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      cancelFrame(update);
      cancelFrame(render);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', hidden);
      controls.dispose();
      stage.dispose();
      running.current = null;
    };
  }, [setScreen]);

  const find = useCallback((x: number, y: number) => {
    const game = running.current;
    return game ? thingAt(x, y, game.drawn, view.current) : null;
  }, []);
  const near = useCallback((x: number, y: number) => find(x, y) !== null, [find]);

  const onSolved = useCallback((helps: number) => board && running.current?.solve(board.id, helps), [board]);
  const onDone = useCallback(() => setBoard(null), []);

  useHover(screen === 'rest', quiet, find, () => setScreen('invited'));
  useAway(screen === 'invited' && !focused, near, quiet, () => setScreen('rest'));

  return (
    <>
      <div className="sea" data-screen={screen}>
        <canvas ref={canvas} className="sea__canvas" aria-hidden="true" />
        <div className="sea__grain" aria-hidden="true" />
      </div>
      <div className="sea-ui">
        {screen !== 'playing' && (
          <button
            type="button"
            className="sea-ui__invite"
            aria-label={t('login.seaGame')}
            onFocus={() => {
              setFocused(true);
              if (screenRef.current === 'rest') setScreen('invited');
            }}
            onBlur={() => {
              setFocused(false);
              if (screenRef.current === 'invited') setScreen('rest');
            }}
            onClick={() => {
              if (screenRef.current === 'rest') setScreen('invited');
              running.current?.start();
            }}
          >
            <Play size={18} aria-hidden="true" />
          </button>
        )}
        {screen === 'playing' && (
          <button type="button" className="sea-ui__back" onClick={() => running.current?.leave()}>
            <ArrowLeft size={16} aria-hidden="true" />
            {t('login.backToSignIn')}
          </button>
        )}
        {screen === 'playing' && (
          <div className="sea-lives" aria-hidden="true">
            {Array.from({ length: LIVES }, (_, index) => (
              <Heart key={index} size={22} className="sea-lives__heart" data-lost={index >= lives ? '' : undefined} />
            ))}
          </div>
        )}
        {screen === 'invited' && <Hints />}
        {again && (
          <div className="sea-again" aria-hidden="true">
            <RotateCcw size={20} />
            <kbd className="sea-hints__space" />
            <Mouse size={20} className="sea-hints__pressed" />
          </div>
        )}
        {locked && <LockHints />}
        {diving && <DiveHints />}
        {board && <CripticoBoard key={board.id} clue={board} onSolved={onSolved} onDone={onDone} />}
      </div>
    </>
  );
}
