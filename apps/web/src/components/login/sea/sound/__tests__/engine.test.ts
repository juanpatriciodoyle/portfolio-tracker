/** The engine over a stand-in for Web Audio that remembers what was made, wired, started and freed. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LAYERS, SILENCE, type Cue, type Soundscape } from '../../../../../lib/sea/sound';
import { createSound } from '../engine';
import { MIX } from '../layers';

class Param {
  value: number;
  constructor(value: number) {
    this.value = value;
  }
  private to(value: number) {
    if (!Number.isFinite(value)) throw new TypeError('not a finite value');
    this.value = value;
    return this;
  }
  setValueAtTime(value: number) {
    return this.to(value);
  }
  linearRampToValueAtTime(value: number) {
    return this.to(value);
  }
  exponentialRampToValueAtTime(value: number) {
    if (value <= 0) throw new RangeError('an exponential ramp cannot reach 0');
    return this.to(value);
  }
  setTargetAtTime(value: number) {
    return this.to(value);
  }
  cancelScheduledValues() {
    return this;
  }
}

class FakeNode {
  kind: string;
  outputs = new Set<unknown>();
  freed = false;
  gain = new Param(1);
  frequency = new Param(440);
  Q = new Param(1);
  playbackRate = new Param(1);
  threshold = new Param(0);
  knee = new Param(0);
  ratio = new Param(1);
  attack = new Param(0);
  release = new Param(0);
  type = '';
  buffer: unknown = null;
  loop = false;
  started: number | null = null;
  stopped = false;
  onended: (() => void) | null = null;
  constructor(kind: string) {
    this.kind = kind;
  }
  connect(to: unknown) {
    this.outputs.add(to);
    return to;
  }
  disconnect() {
    this.outputs.clear();
    this.freed = true;
  }
  start(at = 0) {
    this.started = at;
  }
  stop() {
    this.stopped = true;
  }
}

class FakeContext {
  currentTime = 0;
  sampleRate = 4000;
  nodes: FakeNode[] = [];
  destination = new FakeNode('destination');
  resume = vi.fn(async () => {});
  suspend = vi.fn(async () => {});
  close = vi.fn(async () => {});
  private node(kind: string) {
    const node = new FakeNode(kind);
    this.nodes.push(node);
    return node;
  }
  createGain = () => this.node('gain');
  createBiquadFilter = () => this.node('filter');
  createOscillator = () => this.node('oscillator');
  createBufferSource = () => this.node('buffer');
  createDynamicsCompressor = () => this.node('compressor');
  createBuffer = (_channels: number, length: number, rate: number) => {
    const data = new Float32Array(length);
    return { duration: length / rate, getChannelData: () => data };
  };
}

let ctx: FakeContext;
let factory: ReturnType<typeof vi.fn<() => AudioContext>>;

beforeEach(() => {
  vi.useFakeTimers();
  ctx = new FakeContext();
  factory = vi.fn(() => ctx as unknown as AudioContext);
});
afterEach(() => {
  vi.useRealTimers();
});

/** Time goes by for the audio clock and the timers together. */
function pass(seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 10); i += 1) {
    ctx.currentTime += 0.1;
    vi.advanceTimersByTime(100);
  }
}

const master = () => ctx.nodes.find((node) => node.outputs.has(ctx.destination))!;
const sources = () => ctx.nodes.filter((node) => node.kind === 'oscillator' || node.kind === 'buffer');
const scape = (changes: Partial<Soundscape>): Soundscape => ({ ...SILENCE, ...changes });
const everything = scape({ ...Object.fromEntries(LAYERS.map((layer) => [layer, 1])), music: 'home' });
/** The nodes made by doing that. */
function made(act: () => void): FakeNode[] {
  const before = ctx.nodes.length;
  act();
  return ctx.nodes.slice(before);
}

describe('the sound engine', () => {
  it('makes nothing until it is started', () => {
    const sound = createSound(factory);
    sound.set(everything);
    sound.play('splash');
    sound.mute(true);
    sound.mute(false);
    sound.stop();
    pass(1);
    expect(factory).not.toHaveBeenCalled();
  });

  it('wakes once and fades in, through a limiter', () => {
    const sound = createSound(factory);
    sound.start();
    sound.start();
    expect(factory).toHaveBeenCalledTimes(1);
    expect(ctx.resume).toHaveBeenCalled();
    expect(master().gain.value).toBeGreaterThan(0);
    expect(master().gain.value).toBeLessThanOrEqual(0.6);
    const limiter = ctx.nodes.find((node) => node.kind === 'compressor')!;
    expect(limiter.outputs).toContain(master());
  });

  it('builds a layer when it is first heard, and moves its level with the soundscape', () => {
    const sound = createSound(factory);
    sound.start();
    expect(sources()).toHaveLength(0);
    const water = made(() => sound.set(scape({ water: 1 })));
    const level = water.find((node) => node.kind === 'gain')!;
    expect(level.gain.value).toBeCloseTo(MIX.water);
    expect(made(() => sound.set(scape({ water: 0.5 })))).toEqual([]);
    expect(level.gain.value).toBeCloseTo(MIX.water / 2);
    sound.set(SILENCE);
    expect(level.gain.value).toBe(0);
  });

  it('runs every layer for a long while without a hitch', () => {
    const sound = createSound(factory);
    sound.start();
    sound.set(everything);
    expect(() => pass(30)).not.toThrow();
  });

  it('fades out on stop, rests, and wakes again', () => {
    const sound = createSound(factory);
    sound.start();
    sound.stop();
    expect(master().gain.value).toBe(0);
    expect(ctx.suspend).not.toHaveBeenCalled();
    pass(2);
    expect(ctx.suspend).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    sound.start();
    expect(ctx.resume).toHaveBeenCalledTimes(2);
    expect(master().gain.value).toBeGreaterThan(0);
  });

  it('does not rest if it is started again while fading', () => {
    const sound = createSound(factory);
    sound.start();
    sound.stop();
    pass(0.5);
    sound.start();
    pass(3);
    expect(ctx.suspend).not.toHaveBeenCalled();
  });

  it('mutes and comes back', () => {
    const sound = createSound(factory);
    sound.mute(true);
    sound.start();
    expect(ctx.resume).not.toHaveBeenCalled();
    expect(master().gain.value).toBe(0);
    expect(made(() => (sound.set(everything), sound.play('splash'), pass(1)))).toEqual([]);
    sound.mute(false);
    expect(ctx.resume).toHaveBeenCalled();
    expect(master().gain.value).toBeGreaterThan(0);
    sound.mute(true);
    expect(master().gain.value).toBe(0);
    pass(1);
    expect(ctx.suspend).toHaveBeenCalled();
  });

  it('answers with a short sound, once for two at the same instant', () => {
    const sound = createSound(factory);
    sound.start();
    expect(made(() => sound.play('splash')).length).toBeGreaterThan(0);
    expect(made(() => sound.play('splash'))).toEqual([]);
    pass(0.2);
    expect(made(() => sound.play('splash')).length).toBeGreaterThan(0);
    sound.stop();
    expect(made(() => sound.play('bite'))).toEqual([]);
  });

  it('has something to play for every short sound', () => {
    const cues: Cue[] = ['leap', 'splash', 'lunge', 'bite', 'blow', 'miss', 'flash', 'repel', 'struck', 'dark', 'relit', 'lamp', 'won', 'lost', 'star', 'caught', 'sign', 'thunder', 'sent', 'breach', 'perfect', 'rescued', 'bark', 'shield', 'whale', 'ghost', 'meteors', 'wood', 'brass', 'candle', 'key', 'solved'];
    const sound = createSound(factory);
    sound.start();
    for (const cue of cues) expect(made(() => sound.play(cue, 2)).filter((node) => node.started !== null).length, cue).toBeGreaterThan(0);
    for (let n = 0; n <= 17; n += 1) expect(() => (pass(0.1), sound.play('candle', n))).not.toThrow();
  });

  it('sounds the piece that opens a lock as the one before it, a step higher', () => {
    const sound = createSound(factory);
    sound.start();
    const note = (cue: Cue, n?: number) => {
      pass(0.2);
      return made(() => sound.play(cue, n)).find((node) => node.kind === 'oscillator')?.frequency.value;
    };
    expect(note('last')).toBeUndefined();
    const third = note('candle', 3)!;
    expect(note('last')).toBeGreaterThan(third);
    note('solved');
    expect(note('last')).toBeUndefined();
  });

  it('plays the tune the soundscape asks for, and lets it die away', () => {
    const sound = createSound(factory);
    sound.start();
    sound.set(scape({ music: 'calm' }));
    const notes = made(() => pass(3)).filter((node) => node.started !== null);
    expect(notes.length).toBeGreaterThan(8);
    const starts = notes.map((node) => node.started!);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    const fader = [...notes[0]!.outputs].flatMap((level) => [...(level as FakeNode).outputs])[0] as FakeNode;
    sound.set(SILENCE);
    expect(fader.gain.value).toBe(0);
    pass(3);
    expect(fader.freed).toBe(true);
    expect(made(() => pass(2))).toEqual([]);
  });

  it('frees everything when it is disposed of, and does nothing after', () => {
    const sound = createSound(factory);
    sound.start();
    sound.set(everything);
    pass(3);
    sound.set(scape({ ...everything, music: 'calm' }));
    sound.play('thunder');
    pass(0.5);
    sound.dispose();
    pass(0.5);
    expect(ctx.nodes.filter((node) => !node.freed)).toEqual([]);
    expect(sources().filter((node) => node.started !== null && !node.stopped)).toEqual([]);
    expect(ctx.close).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    expect(made(() => (sound.start(), sound.set(everything), sound.play('splash'), sound.stop(), sound.dispose(), pass(1)))).toEqual([]);
  });

  it('can be disposed of before it ever sounded', () => {
    const sound = createSound(factory);
    sound.dispose();
    sound.start();
    expect(factory).not.toHaveBeenCalled();
  });

  it('goes on in silence where there is no Web Audio', () => {
    const sound = createSound(() => {
      throw new Error('no audio here');
    });
    expect(() => {
      sound.start();
      sound.set(everything);
      sound.play('splash');
      sound.mute(true);
      sound.stop();
      sound.dispose();
    }).not.toThrow();
  });
});
