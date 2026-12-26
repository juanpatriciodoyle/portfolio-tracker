/**
 * The few ways a sound is made here: a tone, a puff of filtered noise, a guitar string and a flute's note. Each sounds
 * once and is then freed; whatever is still sounding can be freed at once.
 */
import { clamp } from '../../../../lib/sea/math';

export interface Envelope {
  at: number;
  /** Seconds up to full, and then down to nothing. */
  attack?: number;
  decay: number;
  gain: number;
}

export interface Tone extends Envelope {
  freq: number;
  /** It slides there by the end. */
  to?: number;
  type?: OscillatorType;
  /** Little above this passes. */
  cutoff?: number;
}

export interface Hiss extends Envelope {
  filter: BiquadFilterType;
  freq: number;
  to?: number;
  q?: number;
}

export interface Kit {
  readonly ctx: AudioContext;
  /** Two seconds of white noise, for all that need it. */
  readonly noise: AudioBuffer;
  tone(out: AudioNode, tone: Tone): void;
  hiss(out: AudioNode, hiss: Hiss): void;
  /** A guitar string, ringing as long as a string does. */
  pluck(out: AudioNode, pitch: number, at: number, gain: number): void;
  /** A flute's note, held `seconds`. */
  flute(out: AudioNode, pitch: number, at: number, seconds: number, gain: number): void;
  free(): void;
}

export const hz = (pitch: number): number => 440 * 2 ** ((pitch - 69) / 12);

const ATTACK = 0.01;
/** As good as nothing: an exponential ramp cannot reach 0. */
const SILENT = 0.0001;
/** Strings are made at half the usual rate: cheaper, and with less edge. */
const STRING_RATE = 22050;
/** The average size of a string's first tenth of a second. */
const STRING_LOUDNESS = 0.2;

/** Karplus and Strong's string: a period of noise fed back through an average, which takes the edge off as it goes. */
function ring(data: Float32Array, period: number, damping: number): void {
  let soft = 0;
  let mean = 0;
  for (let i = 0; i <= period; i += 1) {
    soft += (Math.random() * 2 - 1 - soft) * 0.6;
    data[i] = soft;
    mean += soft / (period + 1);
  }
  for (let i = 0; i <= period; i += 1) data[i]! -= mean;
  for (let i = period + 1; i < data.length; i += 1) data[i] = damping * 0.5 * (data[i - period]! + data[i - period - 1]!);
  // Every note starts as loud as every other, whatever the dice gave it.
  const start = Math.min(data.length, STRING_RATE / 10);
  let power = 0;
  for (let i = 0; i < start; i += 1) power += data[i]! ** 2 / start;
  const even = STRING_LOUDNESS / (Math.sqrt(power) || 1);
  // And none clicks as it ends.
  const tail = Math.min(data.length, 500);
  for (let i = 0; i < data.length; i += 1) data[i]! *= even * Math.min(1, (data.length - 1 - i) / tail);
}

export function createKit(ctx: AudioContext): Kit {
  const sounding = new Map<AudioScheduledSourceNode, AudioNode[]>();
  const strings = new Map<number, { buffer: AudioBuffer; rate: number }>();
  const noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 2), ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;

  const drop = (source: AudioScheduledSourceNode) => {
    sounding.get(source)?.forEach((node) => node.disconnect());
    sounding.delete(source);
  };
  /** Frees `source` and what it feeds once it has ended. */
  const track = (source: AudioScheduledSourceNode, nodes: AudioNode[]) => {
    sounding.set(source, [source, ...nodes]);
    source.onended = () => drop(source);
  };
  /** From the source, through each of the nodes, to `out`. */
  const patch = (source: AudioScheduledSourceNode, nodes: AudioNode[], out: AudioNode) => {
    [source, ...nodes, out].reduce((from, to) => {
      from.connect(to);
      return to;
    });
    track(source, nodes);
  };

  const shaped = ({ at, attack = ATTACK, decay, gain }: Envelope) => {
    const node = ctx.createGain();
    node.gain.setValueAtTime(0, at);
    node.gain.linearRampToValueAtTime(gain, at + attack);
    node.gain.exponentialRampToValueAtTime(SILENT, at + attack + decay);
    return node;
  };
  const filtered = (type: BiquadFilterType, freq: number, q = 0.7) => {
    const node = ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = freq;
    node.Q.value = q;
    return node;
  };

  return {
    ctx,
    noise,
    tone(out, { freq, to, type = 'sine', cutoff, ...envelope }) {
      const end = envelope.at + (envelope.attack ?? ATTACK) + envelope.decay;
      const source = ctx.createOscillator();
      source.type = type;
      source.frequency.setValueAtTime(freq, envelope.at);
      if (to !== undefined) source.frequency.exponentialRampToValueAtTime(to, end);
      patch(source, [...(cutoff === undefined ? [] : [filtered('lowpass', cutoff)]), shaped(envelope)], out);
      source.start(envelope.at);
      source.stop(end + 0.05);
    },
    hiss(out, { filter, freq, to, q, ...envelope }) {
      const end = envelope.at + (envelope.attack ?? ATTACK) + envelope.decay;
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const band = filtered(filter, freq, q);
      band.frequency.setValueAtTime(freq, envelope.at);
      if (to !== undefined) band.frequency.exponentialRampToValueAtTime(to, end);
      patch(source, [band, shaped(envelope)], out);
      source.start(envelope.at, Math.random() * noise.duration);
      source.stop(end + 0.05);
    },
    pluck(out, pitch, at, gain) {
      let made = strings.get(pitch);
      if (!made) {
        const freq = hz(pitch);
        const period = Math.round(STRING_RATE / freq);
        // Low strings ring longer.
        const seconds = clamp(3 - (pitch - 40) / 20, 1, 3);
        const buffer = ctx.createBuffer(1, Math.round(seconds * STRING_RATE), STRING_RATE);
        ring(buffer.getChannelData(0), period, Math.exp(Math.log(0.001) / (seconds * freq)));
        // The average adds half a sample to the period: played that much faster, it is in tune.
        made = { buffer, rate: (freq * (period + 0.5)) / STRING_RATE };
        strings.set(pitch, made);
      }
      const source = ctx.createBufferSource();
      source.buffer = made.buffer;
      source.playbackRate.value = made.rate;
      const level = ctx.createGain();
      level.gain.value = gain;
      patch(source, [level], out);
      source.start(at);
    },
    flute(out, pitch, at, seconds, gain) {
      const end = at + seconds + 0.08;
      const source = ctx.createOscillator();
      source.type = 'triangle';
      source.frequency.value = hz(pitch);
      const breath = ctx.createGain();
      breath.gain.setValueAtTime(0, at);
      breath.gain.linearRampToValueAtTime(gain, at + 0.04);
      breath.gain.setValueAtTime(gain, at + Math.max(0.04, seconds - 0.04));
      breath.gain.exponentialRampToValueAtTime(SILENT, end);
      patch(source, [filtered('lowpass', 2400), breath], out);
      // A slow waver, as of a held breath.
      const waver = ctx.createOscillator();
      waver.frequency.value = 5;
      const depth = ctx.createGain();
      depth.gain.value = hz(pitch) * 0.006;
      waver.connect(depth);
      depth.connect(source.frequency);
      track(waver, [depth]);
      for (const each of [source, waver]) {
        each.start(at);
        each.stop(end + 0.02);
      }
    },
    free() {
      for (const source of [...sounding.keys()]) {
        source.stop();
        drop(source);
      }
    },
  };
}
