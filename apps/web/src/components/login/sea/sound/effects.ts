/**
 * The short sounds: what answers a hop, a bite, the turn of a puzzle or a rare sight. All soft, and the loud ones low:
 * nobody is to be startled.
 */
import type { Cue } from '../../../../lib/sea/sound';
import { hz, type Kit } from './synth';

/** `n` is how many candles are alight. */
type Effect = (kit: Kit, out: AudioNode, at: number, n: number) => void;

/** A small bell: a note, and a partial above it that dies sooner. */
function bell(kit: Kit, out: AudioNode, pitch: number, at: number, gain: number, decay: number): void {
  kit.tone(out, { freq: hz(pitch), at, attack: 0.008, decay, gain });
  kit.tone(out, { freq: hz(pitch) * 2.76, at, attack: 0.004, decay: decay * 0.3, gain: gain * 0.2 });
}

/** Bells one after another, `step` seconds apart. */
function chime(kit: Kit, out: AudioNode, pitches: readonly number[], at: number, step: number, gain: number, decay: number): void {
  pitches.forEach((pitch, i) => bell(kit, out, pitch, at + i * step, gain, decay));
}

/** A low soft knock of something heavy, with the water round it. */
function thud(kit: Kit, out: AudioNode, at: number, from: number, to: number, decay: number): void {
  kit.tone(out, { freq: from, to, at, attack: 0.012, decay, gain: 0.35 });
  kit.hiss(out, { filter: 'lowpass', freq: from * 4, at, attack: 0.015, decay, gain: 0.8 });
}

/** Each candle one step up a scale of five notes from middle C. */
function candlePitch(alight: number): number {
  const step = Math.max(0, alight - 1);
  return 60 + 12 * Math.floor(step / 5) + [0, 2, 4, 7, 9][step % 5]!;
}

export const EFFECTS: Record<Exclude<Cue, 'last'>, Effect> = {
  wood: (kit, out, at) => {
    kit.tone(out, { type: 'triangle', freq: 240, to: 150, at, attack: 0.003, decay: 0.08, gain: 0.3 });
    kit.hiss(out, { filter: 'bandpass', freq: 900, q: 2, at, attack: 0.002, decay: 0.035, gain: 0.9 });
  },
  brass: (kit, out, at) => {
    bell(kit, out, 86, at, 0.1, 0.14);
    kit.hiss(out, { filter: 'highpass', freq: 4000, at, attack: 0.001, decay: 0.018, gain: 0.08 });
  },
  candle: (kit, out, at, n) => {
    bell(kit, out, candlePitch(n), at, 0.16, 1.1);
    kit.hiss(out, { filter: 'bandpass', freq: 1400, at, attack: 0.02, decay: 0.15, gain: 0.25 });
  },
  key: (kit, out, at) => {
    kit.tone(out, { freq: 330, at, attack: 0.003, decay: 0.035, gain: 0.1 });
    kit.hiss(out, { filter: 'bandpass', freq: 2200, q: 1.5, at, attack: 0.002, decay: 0.025, gain: 0.5 });
  },
  solved: (kit, out, at) => chime(kit, out, [84, 88, 91], at, 0.09, 0.11, 1.4),

  leap: (kit, out, at) => kit.hiss(out, { filter: 'bandpass', freq: 350, to: 900, q: 1, at, attack: 0.06, decay: 0.2, gain: 0.8 }),
  splash: (kit, out, at) => kit.hiss(out, { filter: 'lowpass', freq: 2200, to: 450, at, attack: 0.015, decay: 0.45, gain: 0.6 }),
  miss: (kit, out, at) => kit.hiss(out, { filter: 'lowpass', freq: 1600, to: 400, at, attack: 0.02, decay: 0.3, gain: 0.6 }),
  lunge: (kit, out, at) => {
    kit.tone(out, { freq: 65, to: 130, at, attack: 0.2, decay: 0.3, gain: 0.2 });
    kit.hiss(out, { filter: 'lowpass', freq: 300, to: 900, at, attack: 0.2, decay: 0.25, gain: 0.55 });
  },
  bite: (kit, out, at) => thud(kit, out, at, 130, 55, 0.25),
  blow: (kit, out, at) => thud(kit, out, at, 95, 45, 0.35),
  struck: (kit, out, at) => thud(kit, out, at, 170, 80, 0.18),
  flash: (kit, out, at) => {
    kit.hiss(out, { filter: 'highpass', freq: 3000, at, attack: 0.01, decay: 0.15, gain: 0.14 });
    kit.tone(out, { freq: 880, to: 1320, at, attack: 0.02, decay: 0.2, gain: 0.07 });
  },
  repel: (kit, out, at) => kit.hiss(out, { filter: 'bandpass', freq: 1200, to: 300, q: 2, at, attack: 0.03, decay: 0.4, gain: 1.1 }),
  dark: (kit, out, at) => kit.tone(out, { type: 'triangle', freq: 330, to: 110, at, attack: 0.05, decay: 0.8, gain: 0.16 }),
  relit: (kit, out, at) => {
    kit.tone(out, { freq: 220, to: 440, at, attack: 0.15, decay: 0.5, gain: 0.13 });
    kit.hiss(out, { filter: 'highpass', freq: 2500, at, attack: 0.02, decay: 0.2, gain: 0.05 });
  },

  lamp: (kit, out, at) => chime(kit, out, [55, 62, 67], at, 0.06, 0.13, 3),
  won: (kit, out, at) => chime(kit, out, [67, 71, 74, 79], at, 0.16, 0.12, 1.2),
  lost: (kit, out, at) => chime(kit, out, [64, 60, 57], at, 0.35, 0.11, 1.4),
  star: (kit, out, at) => chime(kit, out, [96, 100, 103], at, 0.08, 0.04, 0.9),
  caught: (kit, out, at) => chime(kit, out, [72, 76, 79, 84], at, 0.04, 0.08, 1.6),

  sign: (kit, out, at) => {
    // A low far horn, and the first of the wind.
    kit.tone(out, { type: 'triangle', freq: 98, at, attack: 0.5, decay: 1.4, gain: 0.16 });
    kit.hiss(out, { filter: 'bandpass', freq: 300, to: 600, q: 1, at, attack: 0.8, decay: 1.2, gain: 0.9 });
  },
  thunder: (kit, out, at) => {
    // Far off: a long low roll with no crack to it.
    kit.hiss(out, { filter: 'lowpass', freq: 160, to: 60, at, attack: 0.5, decay: 2.6, gain: 1.6 });
    kit.hiss(out, { filter: 'lowpass', freq: 90, at: at + 0.7, attack: 0.6, decay: 3, gain: 1.4 });
  },
  sent: (kit, out, at) => {
    chime(kit, out, [69, 76], at, 0.3, 0.08, 1.5);
    kit.hiss(out, { filter: 'bandpass', freq: 800, at, attack: 0.3, decay: 0.6, gain: 0.4 });
  },
  breach: (kit, out, at) => {
    kit.hiss(out, { filter: 'lowpass', freq: 1400, to: 300, at, attack: 0.08, decay: 1, gain: 0.85 });
    kit.tone(out, { freq: 70, to: 40, at, attack: 0.05, decay: 0.6, gain: 0.25 });
  },

  perfect: (kit, out, at) => chime(kit, out, [88, 93], at, 0.08, 0.09, 0.6),
  rescued: (kit, out, at) => chime(kit, out, [72, 76, 79], at, 0.13, 0.12, 1.1),
  bark: (kit, out, at) => {
    for (const each of [at, at + 0.17]) kit.tone(out, { type: 'sawtooth', freq: 430, to: 250, cutoff: 1300, at: each, attack: 0.01, decay: 0.09, gain: 0.14 });
  },
  shield: (kit, out, at) => {
    kit.tone(out, { type: 'triangle', freq: 390, to: 300, at, attack: 0.004, decay: 0.14, gain: 0.3 });
    kit.hiss(out, { filter: 'bandpass', freq: 1200, q: 3, at, attack: 0.002, decay: 0.07, gain: 1 });
  },
  whale: (kit, out, at) => {
    kit.tone(out, { freq: 170, to: 320, at, attack: 0.6, decay: 0.9, gain: 0.14 });
    kit.tone(out, { freq: 300, to: 190, at: at + 1.3, attack: 0.5, decay: 1.4, gain: 0.12 });
  },
  ghost: (kit, out, at) => {
    // Two pipes a hair apart, beating against each other.
    for (const freq of [523, 529]) kit.tone(out, { freq, at, attack: 0.9, decay: 2.2, gain: 0.05 });
    bell(kit, out, 76, at + 1, 0.05, 2);
  },
  meteors: (kit, out, at) => {
    const sky = [96, 98, 100, 103, 105];
    for (let i = 0; i < 10; i += 1) bell(kit, out, sky[Math.floor(Math.random() * sky.length)]!, at + i * 0.2 + Math.random() * 0.1, 0.045, 0.7);
  },
};
