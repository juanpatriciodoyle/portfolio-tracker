/**
 * The sea game's sound, made in the browser with Web Audio as it goes: no files, nothing downloaded. Layers of the sea
 * and the shore follow the soundscape, short sounds answer what happens and the tunes are played from the score, all
 * through a limiter. Nothing is made until the first `start`, which must come from a click or a key.
 */
import { notesBetween, secondsPerBeat, TUNES, type Note } from '../../../../lib/sea/score';
import { LAYERS, SILENCE, type Cue, type LayerName, type Music, type Soundscape } from '../../../../lib/sea/sound';
import { EFFECTS } from './effects';
import { createLayer, MIX, type Layer } from './layers';
import { createKit, hz, type Kit } from './synth';

export interface Sound {
  /** Fades in. The first time it must be on a click or a key, or the browser keeps it quiet. */
  start(): void;
  /** Fades out, and rests. */
  stop(): void;
  mute(muted: boolean): void;
  /** What should be heard now: call it as often as the world moves. */
  set(scape: Soundscape): void;
  /** `n` is how many candles are alight. */
  play(cue: Cue, n?: number): void;
  dispose(): void;
}

/** The level after the limiter, which itself lifts quiet sounds by some 6 dB: together nothing comes near clipping. */
const LEVEL = 0.55;
const BUS = { ambience: 1, music: 0.2, effects: 0.6 } as const;
/** The guitar alone is brought up to sit over the water; the dance, with its drum and flute, a little down. */
const TUNE_LEVEL: Record<Exclude<Music, 'none'>, number> = { calm: 1.35, home: 0.75 };
/** Seconds to come and go. */
const FADE = { start: 2, stop: 1.2, mute: 0.3, tuneIn: 2, tuneOut: 1.8, end: 0.05 } as const;
/** How quickly a layer moves to its new level. */
const GLIDE = 0.4;
/** Seconds ahead that short sounds and notes are set down, and how often. */
const AHEAD = 0.3;
const EVERY_MS = 100;
/** The same short sound twice within this many seconds is one. */
const AGAIN = 0.04;

interface Graph {
  ctx: AudioContext;
  kit: Kit;
  buses: { ambience: GainNode; music: GainNode; effects: GainNode };
  limiter: DynamicsCompressorNode;
  master: GainNode;
  /** Each made when first heard. */
  layers: Map<LayerName, Layer & { target: number }>;
  /** The tune playing: its own fader, when its first beat sounds and how far its notes are set down. */
  tune: { name: Exclude<Music, 'none'>; fader: GainNode; since: number; beat: number } | null;
  /** Tunes dying away. */
  fading: { fader: GainNode; until: number }[];
}

const VOICES: Record<Note['voice'], (kit: Kit, out: AudioNode, note: Note, at: number, seconds: number) => void> = {
  guitar: (kit, out, { pitch, loud }, at) => kit.pluck(out, pitch, at, loud),
  flute: (kit, out, { pitch, loud }, at, seconds) => kit.flute(out, pitch, at, seconds, loud * 0.5),
  drum: (kit, out, { pitch, loud }, at) => kit.tone(out, { freq: hz(pitch) * 2, to: hz(pitch), at, attack: 0.005, decay: 0.18, gain: loud }),
};

const ignore = () => {};

/** Moves a level to `to` in `seconds`, from wherever it is. */
function fade(param: AudioParam, to: number, seconds: number, now: number): void {
  const from = param.value;
  param.cancelScheduledValues(now);
  param.setValueAtTime(from, now);
  param.linearRampToValueAtTime(to, now + seconds);
}

function build(ctx: AudioContext): Graph {
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -12;
  limiter.knee.value = 8;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.3;
  const master = ctx.createGain();
  master.gain.value = 0;
  limiter.connect(master);
  master.connect(ctx.destination);
  const bus = (level: number) => {
    const node = ctx.createGain();
    node.gain.value = level;
    node.connect(limiter);
    return node;
  };
  const buses = { ambience: bus(BUS.ambience), music: bus(BUS.music), effects: bus(BUS.effects) };
  return { ctx, kit: createKit(ctx), buses, limiter, master, layers: new Map(), tune: null, fading: [] };
}

function changeTune(graph: Graph, name: Music): void {
  const { ctx, tune } = graph;
  const now = ctx.currentTime;
  if (tune) {
    fade(tune.fader.gain, 0, FADE.tuneOut, now);
    graph.fading.push({ fader: tune.fader, until: now + FADE.tuneOut });
    graph.tune = null;
  }
  if (name === 'none') return;
  const fader = ctx.createGain();
  fader.gain.value = 0;
  fade(fader.gain, TUNE_LEVEL[name], FADE.tuneIn, now);
  fader.connect(graph.buses.music);
  graph.tune = { name, fader, since: now + 0.1, beat: 0 };
}

function follow(graph: Graph, scape: Soundscape): void {
  const { ctx, kit, layers, buses } = graph;
  for (const name of LAYERS) {
    const target = scape[name] * MIX[name];
    let layer = layers.get(name);
    if (!layer) {
      if (target <= 0) continue;
      layer = { ...createLayer(kit, name, buses.ambience), target: 0 };
      layers.set(name, layer);
    }
    // Only a change worth hearing, or this would fill the timeline every frame.
    if (Math.abs(target - layer.target) < MIX[name] * 0.01 && (target > 0) === (layer.target > 0)) continue;
    layer.level.gain.setTargetAtTime(target, ctx.currentTime, GLIDE);
    layer.target = target;
  }
  if (scape.music !== (graph.tune?.name ?? 'none')) changeTune(graph, scape.music);
}

/** Sets down the short sounds and the notes of the next moment. */
function tick(graph: Graph): void {
  const { ctx, kit, tune, layers } = graph;
  const now = ctx.currentTime;
  for (const layer of layers.values()) if (layer.target > 0) layer.tick(now, now + AHEAD);
  if (tune) {
    const written = TUNES[tune.name];
    const seconds = secondsPerBeat(written);
    const to = (now + AHEAD - tune.since) / seconds;
    // What a late timer missed is let go, not played all at once.
    const from = Math.max(tune.beat, (now - tune.since) / seconds);
    for (const { note, beat } of notesBetween(written, from, to)) VOICES[note.voice](kit, tune.fader, note, tune.since + beat * seconds, note.length * seconds);
    tune.beat = Math.max(tune.beat, to);
  }
  graph.fading = graph.fading.filter(({ fader, until }) => {
    if (now < until) return true;
    fader.disconnect();
    return false;
  });
}

function release(graph: Graph): void {
  graph.kit.free();
  for (const layer of graph.layers.values()) layer.free();
  const faders = [graph.tune?.fader, ...graph.fading.map((each) => each.fader)];
  for (const node of [...faders, ...Object.values(graph.buses), graph.limiter, graph.master]) node?.disconnect();
  void graph.ctx.close().catch(ignore);
}

export function createSound(context: () => AudioContext = () => new AudioContext()): Sound {
  let graph: Graph | null = null;
  let scape: Soundscape = SILENCE;
  let playing = false;
  let muted = false;
  /** Disposed of, or there is no Web Audio here. */
  let over = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  let resting: ReturnType<typeof setTimeout> | undefined;
  const heard = new Map<string, number>();
  /** The last turn of a lock, for the one that opens it. */
  let turned: { cue: 'wood' | 'brass' | 'candle'; n: number } | null = null;

  const halt = () => {
    clearTimeout(resting);
    clearInterval(timer);
    timer = undefined;
  };

  function rise(seconds: number): void {
    if (!graph) return;
    clearTimeout(resting);
    void graph.ctx.resume().catch(ignore);
    follow(graph, scape);
    fade(graph.master.gain, LEVEL, seconds, graph.ctx.currentTime);
    tick(graph);
    timer ??= setInterval(() => graph && tick(graph), EVERY_MS);
  }

  /** Down, and once it is quiet the context rests. */
  function fall(seconds: number): void {
    if (!graph) return;
    const { ctx, master } = graph;
    fade(master.gain, 0, seconds, ctx.currentTime);
    clearTimeout(resting);
    resting = setTimeout(() => {
      halt();
      void ctx.suspend().catch(ignore);
    }, seconds * 1000 + 100);
  }

  return {
    start() {
      if (over) return;
      playing = true;
      if (!graph) {
        try {
          graph = build(context());
        } catch {
          // No Web Audio: the game goes on in silence.
          over = true;
          return;
        }
      }
      if (muted) fall(FADE.mute);
      else rise(FADE.start);
    },
    stop() {
      if (!playing) return;
      playing = false;
      fall(FADE.stop);
    },
    mute(value) {
      if (value === muted) return;
      muted = value;
      if (!playing) return;
      if (muted) fall(FADE.mute);
      else rise(FADE.mute);
    },
    set(next) {
      scape = next;
      if (graph && playing && !muted) follow(graph, scape);
    },
    play(cue, n) {
      if (!graph || !playing || muted) return;
      const now = graph.ctx.currentTime;
      const key = `${cue} ${n ?? ''}`;
      if (now - (heard.get(key) ?? -1) < AGAIN) return;
      heard.set(key, now);
      // The piece that opened the lock sounds as the one before it did, a step up.
      const what = cue === 'last' ? turned?.cue : cue;
      const step = cue === 'last' ? (turned?.n ?? 0) + 1 : (n ?? 1);
      if (!what) return;
      if (what === 'wood' || what === 'brass' || what === 'candle') turned = { cue: what, n: step };
      else if (what === 'solved') turned = null;
      EFFECTS[what](graph.kit, graph.buses.effects, now + 0.01, step);
    },
    dispose() {
      if (over) return;
      over = true;
      playing = false;
      halt();
      const last = graph;
      graph = null;
      if (!last) return;
      // A moment to fade, so that it does not click.
      fade(last.master.gain, 0, FADE.end, last.ctx.currentTime);
      setTimeout(() => release(last), FADE.end * 1000 + 30);
    },
  };
}
