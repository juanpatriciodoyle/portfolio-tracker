/**
 * The night itself, over the whole window. The rules step 120 times a second on Motion's frame loop and each frame is
 * drawn between the last two steps; React renders only when the screen changes, never per frame. In Spanish the day's
 * críptico is asked for once the boat has left, and shown on its board at the lighthouse.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronsDown, ChevronsUp, Cog, Crosshair, Flame, Flashlight, Heart, Mouse, MoveHorizontal, Play, RotateCcw, RotateCw, Sailboat, Volume2, VolumeX } from 'lucide-react';
import { cancelFrame, frame } from 'motion/react';
import { useAway } from '../../../hooks/useAway';
import { useHover } from '../../../hooks/useHover';
import { useLoginRoom } from '../../../hooks/useLoginRoom';
import { useQuietZone } from '../../../hooks/useQuietZone';
import type { Criptico } from '../../../contracts/criptico';
import { useTranslation } from '../../../i18n/useTranslation';
import { cripticoSolved, dayCriptico } from '../../../lib/cripticoClient';
import { project, thingAt, unproject, unprojectAt, type View } from '../../../lib/sea/camera';
import type { Cue } from '../../../lib/sea/cueState';
import type { LockKind } from '../../../lib/sea/locks/lock';
import { TEACH } from '../../../lib/sea/cues';
import { KEEP_KEY, levelOf, readKept, type Kept } from '../../../lib/sea/keep';
import { newLook, settle, stepLook } from '../../../lib/sea/look';
import { clamp, towards } from '../../../lib/sea/math';
import { capture, mix, newPose, type Pose } from '../../../lib/sea/pose';
import { judge, newQuality } from '../../../lib/sea/quality';
import { soundscape, soundsFor } from '../../../lib/sea/sound';
import { startNight, stepWorld } from '../../../lib/sea/step';
import { PANEL, panelY, pieceAt } from '../../../lib/sea/tower';
import { groundAt, LIVES, newWorld, NO_INPUT, PLACES, playable, STEP, type Input, type World } from '../../../lib/sea/world';
import { createControls } from './controls';
import { CripticoBoard } from './CripticoBoard';
import { CueKeys } from './CueKeys';
import { createSound } from './sound/engine';
import { createStage, type Marks } from './stage';
import { tonight } from './tonight';
import './sea.css';

export type SeaScreen = 'rest' | 'invited' | 'playing';

/** Where keys and clicks are not for the game. Its own button is: a key pressed on it starts the night. */
const NOT_FOR_THE_GAME = '.login__card, .login__language, .sea-board, button:not(.sea-ui__invite), a, input, select, textarea';
/** How long a move at the last instant slows the world down, and by how much. */
const SLOW = { seconds: 0.45, pace: 0.4 };
/** How far above its thing the keys are drawn, in pixels: on a lock, above its panel. */
const CUE_ABOVE = 58;
const ON_A_LOCK: readonly Cue[] = ['shutters', 'gears', 'candles'];

function kept(): Kept {
  try {
    return readKept(localStorage.getItem(KEEP_KEY));
  } catch {
    return readKept(null);
  }
}

function keep(entry: string): void {
  try {
    localStorage.setItem(KEEP_KEY, entry);
  } catch {
    // Blocked storage: what was reached lasts until the page is left.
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

/** The keys before a lock: choose a piece and turn it, or click it. The candles' flame is moved, or dragged. */
function LockHints({ lock }: { lock: LockKind }) {
  // A shutter is turned over; a gear is put on larger or smaller.
  const Turn = lock === 'gears' ? Cog : RotateCw;
  return (
    <div className="sea-hints" aria-hidden="true">
      <div className="sea-hints__row">
        {lock === 'candles' ? (
          <>
            <span className="sea-hints__pair">
              <kbd><ArrowLeft size={14} /></kbd>
              <kbd><ArrowRight size={14} /></kbd>
              <kbd><ArrowUp size={14} /></kbd>
              <kbd><ArrowDown size={14} /></kbd>
              <Flame size={18} />
            </span>
            <span className="sea-hints__pair">
              <Mouse size={20} className="sea-hints__pressed" />
              <MoveHorizontal size={16} />
              <Flame size={18} />
            </span>
          </>
        ) : (
          <>
            <span className="sea-hints__pair">
              <kbd><ArrowLeft size={14} /></kbd>
              <kbd><ArrowRight size={14} /></kbd>
              <Crosshair size={18} />
            </span>
            <span className="sea-hints__pair">
              <kbd><ArrowUp size={14} /></kbd>
              <kbd><ArrowDown size={14} /></kbd>
              <Turn size={18} />
            </span>
            <span className="sea-hints__pair">
              <Mouse size={20} className="sea-hints__pressed" />
              <Turn size={18} />
            </span>
          </>
        )}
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
  /** A letter typed on the board. */
  typed: () => void;
  toggleSound: () => void;
}

export default function SeaGame({ onScreen }: { onScreen?: (screen: SeaScreen) => void }) {
  const { t, locale } = useTranslation();
  const spanish = useRef(locale === 'es-AR');
  const [screen, setScreenState] = useState<SeaScreen>('rest');
  /** The clue on its board, and the lock before him. */
  const [board, setBoard] = useState<Criptico | null>(null);
  const [locked, setLocked] = useState<LockKind | null>(null);
  /** The night has ended and waits to be played again. */
  const [again, setAgain] = useState(false);
  /** The father's lives left on this trip. */
  const [lives, setLives] = useState(LIVES);
  /** Whether the sound is on, as last left. */
  const [audible, setAudible] = useState(() => kept().sound);
  /** The keys are being played, not the pointer. */
  const [keyed, setKeyed] = useState(false);
  /** The key being shown on a thing for the first time, and where it is drawn. */
  const [cue, setCue] = useState<Cue | null>(null);
  const cueAt = useRef<HTMLDivElement>(null);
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
    const memory = kept();
    const world = newWorld(levelOf(memory.trips), [], null, memory);
    const sound = createSound();
    sound.mute(!memory.sound);
    let written = JSON.stringify(memory);
    let shownCue: Cue | null = null;
    let byKeys = false;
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
    let atLock: LockKind | null = null;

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
      // On the click or the key itself, or the browser would keep it quiet.
      sound.start();
      (document.activeElement as HTMLElement | null)?.blur();
      return true;
    };
    const toggleSound = () => {
      memory.sound = !memory.sound;
      sound.mute(!memory.sound);
      setAudible(memory.sound);
    };
    const controls = createControls({
      playing: () => screenRef.current === 'playing',
      over: ended,
      onStart: start,
      onLeave: () => leave(),
      onMute: toggleSound,
      ignores: (target) => target instanceof Element && target.closest(NOT_FOR_THE_GAME) !== null,
    });
    const leave = () => {
      if (screenRef.current === 'rest') return;
      controls.release();
      sound.stop();
      setScreen('rest');
    };
    const solve = (id: string, helps: number) => {
      solved = { helps };
      cripticoSolved(id);
    };
    running.current = { world, drawn, start, leave, solve, typed: () => sound.play('key'), toggleSound };

    const toWorld = (x: number, y: number) => unproject(drawn.camera, view.current, x, y);
    /** The piece of the lock under a place on the screen. */
    const pieceUnder = ({ x, y }: { x: number; y: number }): Input['pick'] => {
      const { lock, open } = world.tower;
      if (!lock) return null;
      const at = unprojectAt(drawn.camera, view.current, x, y, PANEL.z + drawn.island.z);
      return pieceAt(lock, at.x - PLACES.lighthouse, at.y - panelY(open));
    };
    const read = (): Input => {
      const input = controls.read(toWorld);
      const click = controls.clicked();
      if (click) input.pick = pieceUnder(click);
      // Held over a candle, the pointer draws the flame on.
      const held = world.tower.lock?.kind === 'candles' ? controls.holding() : null;
      input.drag = held ? (pieceUnder(held)?.piece ?? null) : null;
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
      pace = towards(pace, playing && world.cue.now !== null ? TEACH.pace : slowFor > 0 ? SLOW.pace : 1, seconds * 5);
      owed += seconds * calm * pace;
      while (owed >= STEP) {
        owed -= STEP;
        // Left half way, the night waits; the sea itself goes on.
        if (playing || world.phase === 'moored') {
          const events = stepWorld(world, playing ? read() : NO_INPUT, Math.random);
          if (events.length > 0) {
            stage.burst(events);
            for (const event of events) if (event.type === 'perfect') slowFor = SLOW.seconds;
            // Read with the world as this step left it: which lock a turn was on.
            for (const { cue: heard, n } of soundsFor(events, world)) sound.play(heard, n);
          }
        } else world.time += STEP;
        stepLook(look, world, { view: view.current, playing, invited: screenRef.current === 'invited' }, STEP, Math.random);
        [previous, next] = [next, previous];
        capture(world, look, view.current, groundAt(look.mum.x), next);
      }
      sound.set(soundscape(world));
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
      const nowByKeys = playing && controls.steering() === 'keys';
      if (nowByKeys !== byKeys) {
        byKeys = nowByKeys;
        setKeyed(byKeys);
      }
      // Trips won, friends saved and what has been taught are written down as they change.
      const entry = JSON.stringify(world.memory);
      if (entry !== written) {
        written = entry;
        keep(entry);
      }
      const nowCue = playing ? world.cue.now : null;
      if (nowCue !== shownCue) {
        shownCue = nowCue;
        setCue(nowCue);
      }
      // The board comes up as he stands at the foot of the stair; solved, it closes itself.
      const barred = world.phase === 'lamp' && world.tower.bar === 'word' && world.tower.open === 0 && world.tower.climb >= 0;
      const board = !playing || (world.phase !== 'lamp' && world.phase !== 'boarding') ? null : barred ? clue : onBoard;
      if (board !== onBoard) {
        onBoard = board;
        setBoard(board);
      }
      const locked = playing && world.phase === 'lamp' ? (world.tower.lock?.kind ?? null) : null;
      if (locked !== atLock) {
        atLock = locked;
        setLocked(locked);
      }
    };

    const marks: Marks = { charge: false };

    let shown = false;
    const render = ({ delta }: { delta: number }) => {
      if (shown) stage.quality(judge(quality, delta / 1000));
      mix(previous, next, owed / STEP, drawn);
      if (cueAt.current) {
        const at = project(drawn.camera, view.current, drawn.cue.x, drawn.cue.y, drawn.cue.z);
        const x = clamp(at.sx, 80, view.current.width - 80);
        const above = shownCue && ON_A_LOCK.includes(shownCue) ? (PANEL.size / 2) * drawn.camera.ppm + 30 : CUE_ABOVE;
        const y = clamp(at.sy - above, 56, view.current.height - 56);
        cueAt.current.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
      }
      const passed = clamp(drawn.time - seen, 0, 0.1);
      seen = drawn.time;
      marks.charge = screenRef.current === 'playing' && playable(world.phase) && (drawn.boat.cold > 0.01 || drawn.boat.ring < 0.995);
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
      sound.dispose();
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
  const onType = useCallback(() => running.current?.typed(), []);

  useHover(screen === 'rest', quiet, find, () => setScreen('invited'));
  useAway(screen === 'invited' && !focused, near, quiet, () => setScreen('rest'));

  return (
    <>
      <div className="sea" data-screen={screen} data-keys={keyed ? '' : undefined}>
        <canvas ref={canvas} className="sea__canvas" aria-hidden="true" />
        <div className="sea__grain" aria-hidden="true" />
      </div>
      <div className="sea-ui" data-keys={keyed ? '' : undefined}>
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
          <div className="sea-ui__corner">
            <button
              type="button"
              className="sea-ui__sound"
              aria-label={t('login.sea.sound')}
              aria-pressed={audible}
              onClick={(event) => {
                running.current?.toggleSound();
                // Clicked, it gives the keys back to the game.
                if (event.detail > 0) event.currentTarget.blur();
              }}
            >
              {audible ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
            </button>
            <div className="sea-lives" aria-hidden="true">
              {Array.from({ length: LIVES }, (_, index) => (
                <Heart key={index} size={22} className="sea-lives__heart" data-lost={index >= lives ? '' : undefined} />
              ))}
            </div>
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
        {locked && !cue && <LockHints lock={locked} />}
        {cue && <CueKeys key={cue} cue={cue} ref={cueAt} />}
        {board && <CripticoBoard key={board.id} clue={board} onSolved={onSolved} onDone={onDone} onType={onType} />}
      </div>
    </>
  );
}
