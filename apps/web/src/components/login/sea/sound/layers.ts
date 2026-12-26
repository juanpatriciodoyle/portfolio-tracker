/**
 * The sounds that go on for as long as their place or weather does: water on the hull, crickets, the fire, long rollers,
 * a low tide's trickle, wind, creaking ice and rain. Each is a little circuit with a level that follows the soundscape;
 * the short sounds in it (a slap, a chirp, a crack) are set down a moment ahead.
 */
import type { LayerName } from '../../../../lib/sea/sound';
import type { Kit } from './synth';

/** Sets down its short sounds from `now` to `until`. */
type Tick = (now: number, until: number) => void;

export interface Layer {
  level: GainNode;
  tick: Tick;
  free(): void;
}

/** How loud each is with all there is of it. */
export const MIX: Record<LayerName, number> = { water: 0.26, crickets: 0.03, fire: 0.14, rollers: 0.34, trickle: 0.32, wind: 0.24, creak: 0.22, rain: 0.1 };

/** The parts of one circuit, remembered so that they can all be freed. */
function rig(kit: Kit) {
  const { ctx } = kit;
  const nodes: AudioNode[] = [];
  const sources: AudioScheduledSourceNode[] = [];
  const own = <T extends AudioNode>(node: T): T => {
    nodes.push(node);
    return node;
  };
  const gain = (value: number) => {
    const node = own(ctx.createGain());
    node.gain.value = value;
    return node;
  };
  const filter = (type: BiquadFilterType, freq: number, q = 0.7) => {
    const node = own(ctx.createBiquadFilter());
    node.type = type;
    node.frequency.value = freq;
    node.Q.value = q;
    return node;
  };
  const noise = () => {
    const source = own(ctx.createBufferSource());
    source.buffer = kit.noise;
    source.loop = true;
    source.start(0, Math.random() * kit.noise.duration);
    sources.push(source);
    return source;
  };
  const osc = (type: OscillatorType, freq: number) => {
    const source = own(ctx.createOscillator());
    source.type = type;
    source.frequency.value = freq;
    source.start();
    sources.push(source);
    return source;
  };
  /** Sways `param` by `depth` either way, `freq` times a second. */
  const sway = (freq: number, depth: number, param: AudioParam) => {
    const by = gain(depth);
    osc('sine', freq).connect(by);
    by.connect(param);
  };
  const chain = (...path: AudioNode[]) => {
    path.reduce((from, to) => {
      from.connect(to);
      return to;
    });
  };
  const free = () => {
    sources.forEach((source) => source.stop());
    nodes.forEach((node) => node.disconnect());
  };
  return { gain, filter, noise, osc, sway, chain, free };
}

const between = (low: number, high: number) => () => low + Math.random() * (high - low);

/** Calls `event` at uneven moments, `gap()` seconds apart. */
function nowAndThen(gap: () => number, event: (at: number) => void): Tick {
  let next = 0;
  return (now, until) => {
    if (next < now) next = now + gap() * Math.random();
    for (; next < until; next += gap()) event(next);
  };
}

/** A short rise and fall of a gate that rests shut. */
function pulse(gate: GainNode, at: number, peak: number, attack: number, release: number): void {
  gate.gain.setValueAtTime(0, at);
  gate.gain.linearRampToValueAtTime(peak, at + attack);
  gate.gain.linearRampToValueAtTime(0, at + attack + release);
}

const steady: Tick = () => {};

const BUILD: Record<LayerName, (parts: ReturnType<typeof rig>, level: GainNode) => Tick> = {
  water({ noise, filter, gain, sway, chain }, level) {
    // The sea along the planks, and now and then a slap against the hull.
    const lap = gain(0.7);
    chain(noise(), filter('bandpass', 450, 0.8), lap, level);
    sway(0.43, 0.3, lap.gain);
    const gate = gain(0);
    chain(noise(), filter('bandpass', 950, 1.4), gate, level);
    return nowAndThen(between(0.6, 2), (at) => pulse(gate, at, 0.3 + Math.random() * 0.6, 0.04, 0.22));
  },
  crickets({ osc, gain, chain }, level) {
    // Two of them, each to its own pitch and time: three quick strokes to a chirp.
    const cricket = (freq: number, every: () => number) => {
      const gate = gain(0);
      chain(osc('sine', freq), gate, level);
      return nowAndThen(every, (at) => {
        for (let stroke = 0; stroke < 3; stroke += 1) pulse(gate, at + stroke * 0.034, 1, 0.006, 0.018);
      });
    };
    const [near, far] = [cricket(4150, between(0.7, 1)), cricket(3650, between(0.9, 1.4))];
    return (now, until) => {
      near(now, until);
      far(now, until);
    };
  },
  fire({ noise, filter, gain, chain }, level) {
    // A low breath of flame under little cracks, most of them faint.
    chain(noise(), filter('lowpass', 260), gain(0.8), level);
    const gate = gain(0);
    chain(noise(), filter('highpass', 1800), gate, level);
    return nowAndThen(between(0.03, 0.25), (at) => pulse(gate, at, 0.6 * Math.random() ** 3, 0.001, 0.008 + Math.random() * 0.012));
  },
  rollers({ noise, filter, gain, sway, chain }, level) {
    // Long swells coming through, hissing where they crest.
    const swell = gain(0.6);
    const foam = gain(0.12);
    chain(noise(), filter('lowpass', 320), swell, level);
    chain(noise(), filter('bandpass', 900, 0.6), foam, level);
    sway(0.13, 0.4, swell.gain);
    sway(0.13, 0.11, foam.gain);
    return steady;
  },
  trickle({ noise, filter, gain, chain }, level) {
    // Water running off the rocks in small drops.
    const drip = filter('bandpass', 2200, 6);
    const gate = gain(0);
    chain(noise(), drip, gate, level);
    return nowAndThen(between(0.05, 0.14), (at) => {
      drip.frequency.setValueAtTime(1300 + Math.random() * 2200, at);
      pulse(gate, at, 0.2 + Math.random() * 0.8, 0.008, 0.035);
    });
  },
  wind({ noise, filter, gain, sway, chain }, level) {
    // A moan that rises and falls, and a thin whistle over it.
    const gusts = gain(0.75);
    const moan = filter('bandpass', 380, 1.2);
    chain(noise(), moan, gusts, level);
    sway(0.11, 150, moan.frequency);
    sway(0.07, 0.25, gusts.gain);
    const whistle = filter('bandpass', 900, 14);
    chain(noise(), whistle, gain(0.35), level);
    sway(0.17, 180, whistle.frequency);
    return steady;
  },
  creak({ osc, filter, gain, chain }, level) {
    // The ice taking the weight: a slow stick and slip that rings in it.
    const slip = osc('sawtooth', 50);
    const gate = gain(0);
    chain(slip, filter('bandpass', 620, 5), gate, level);
    return nowAndThen(between(1.2, 3.6), (at) => {
      const low = 30 + Math.random() * 40;
      slip.frequency.setValueAtTime(low, at);
      slip.frequency.linearRampToValueAtTime(low * (1.4 + Math.random()), at + 0.5);
      pulse(gate, at, 0.4 + Math.random() * 0.6, 0.12, 0.38);
    });
  },
  rain({ noise, filter, gain, sway, chain }, level) {
    const sheet = gain(0.85);
    chain(noise(), filter('highpass', 900), filter('lowpass', 5200), sheet, level);
    sway(0.21, 0.15, sheet.gain);
    return steady;
  },
};

/** Silent until its level is raised. */
export function createLayer(kit: Kit, name: LayerName, out: AudioNode): Layer {
  const parts = rig(kit);
  const level = parts.gain(0);
  level.connect(out);
  return { level, tick: BUILD[name](parts, level), free: parts.free };
}
