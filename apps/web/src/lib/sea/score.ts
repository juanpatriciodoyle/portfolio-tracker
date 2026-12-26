/**
 * The two tunes of the sea game as data: a slow milonga for guitar in the calm of a crossing, and a taquirari in 2/4 as
 * home comes into sight, which the family is to dance. Both written for this game. A beat is a quarter note, two to a
 * bar. Pure.
 */
import type { Music } from './sound';

export type Voice = 'guitar' | 'flute' | 'drum';

export interface Note {
  /** Beats from the start of the tune, and how many it lasts. */
  beat: number;
  length: number;
  /** As MIDI numbers them: 69 is the A at 440 Hz. */
  pitch: number;
  /** 0 to 1. */
  loud: number;
  voice: Voice;
}

export interface Tune {
  /** Beats a minute. */
  tempo: number;
  /** How many beats once round. */
  beats: number;
  notes: readonly Note[];
}

const BAR = 2;
const DRUM = 38;

interface Chord {
  bass: number;
  fifth: number;
  top: readonly [number, number, number];
}

/** A bar of a melody as [pitch, beats]; pitch 0 is a rest. */
type Phrase = readonly (readonly [number, number])[];

const AM: Chord = { bass: 45, fifth: 52, top: [57, 60, 64] };
const DM: Chord = { bass: 50, fifth: 45, top: [57, 62, 65] };
const E7: Chord = { bass: 40, fifth: 47, top: [56, 62, 64] };
const F: Chord = { bass: 41, fifth: 48, top: [57, 60, 65] };
const C: Chord = { bass: 48, fifth: 43, top: [55, 60, 64] };
const G: Chord = { bass: 43, fifth: 50, top: [59, 62, 67] };
const D7: Chord = { bass: 50, fifth: 45, top: [60, 62, 66] };

const at = (beat: number, pitch: number, loud: number, length: number, voice: Voice = 'guitar'): Note => ({ beat, pitch, loud, length, voice });

/** Eight plucks to the bar, the weight on the first, fourth and seventh: the milonga's three, three and two. */
function milonga({ bass, fifth, top: [low, middle, high] }: Chord): Note[] {
  const plucks: [number, number][] = [[bass, 0.85], [low, 0.3], [middle, 0.35], [high, 0.6], [middle, 0.3], [low, 0.3], [fifth, 0.7], [middle, 0.3]];
  return plucks.map(([pitch, loud], i) => at(i / 4, pitch, loud, 0.25));
}

/** Bass and fifth on the two beats, the chord between them, and a soft drum under it all. */
const taquirari = ({ bass, fifth, top }: Chord): Note[] => [
  at(0, bass, 0.8, 0.5),
  at(1, fifth, 0.6, 0.5),
  ...[0.5, 1.5].flatMap((beat) => top.map((pitch) => at(beat, pitch, 0.25, 0.25))),
  at(0, DRUM, 0.7, 0.25, 'drum'),
  at(0.75, DRUM, 0.3, 0.25, 'drum'),
  at(1, DRUM, 0.45, 0.25, 'drum'),
];

function melody(voice: Voice, loud: number, bars: readonly Phrase[]): Note[] {
  return bars.flatMap((bar, index) => {
    let beat = index * BAR;
    return bar.flatMap(([pitch, length]) => {
      const note = at(beat, pitch, loud, length, voice);
      beat += length;
      return pitch ? [note] : [];
    });
  });
}

function tune(tempo: number, chords: readonly Chord[], pattern: (chord: Chord) => Note[], line: readonly Note[]): Tune {
  const under = chords.flatMap((chord, bar) => pattern(chord).map((note) => ({ ...note, beat: note.beat + bar * BAR })));
  return { tempo, beats: chords.length * BAR, notes: [...under, ...line].sort((a, b) => a.beat - b.beat) };
}

export const TUNES: Record<Exclude<Music, 'none'>, Tune> = {
  calm: tune(64, [AM, AM, DM, AM, E7, E7, AM, AM, C, G, AM, E7, F, DM, E7, AM], milonga, melody('guitar', 0.65, [
    [[0, 2]],
    [[69, 0.75], [72, 0.75], [76, 0.5]],
    [[77, 0.75], [76, 0.75], [74, 0.5]],
    [[76, 2]],
    [[74, 0.75], [71, 0.75], [68, 0.5]],
    [[71, 0.75], [74, 0.75], [76, 0.5]],
    [[72, 0.75], [71, 0.75], [69, 0.5]],
    [[69, 2]],
    [[79, 1.5], [76, 0.5]],
    [[74, 0.75], [71, 0.75], [74, 0.5]],
    [[72, 1.5], [76, 0.5]],
    [[71, 2]],
    [[81, 0.75], [77, 0.75], [72, 0.5]],
    [[74, 0.75], [77, 0.75], [81, 0.5]],
    [[80, 0.75], [76, 0.75], [74, 0.5]],
    [[69, 1], [0, 1]],
  ])),
  home: tune(112, [G, G, D7, D7, D7, D7, G, G, C, C, G, G, D7, D7, G, G], taquirari, melody('flute', 0.6, [
    [[74, 0.25], [74, 0.5], [71, 0.25], [74, 0.5], [79, 0.5]],
    [[76, 0.5], [74, 0.5], [71, 1]],
    [[72, 0.25], [72, 0.5], [69, 0.25], [72, 0.5], [78, 0.5]],
    [[76, 0.5], [74, 0.5], [72, 1]],
    [[69, 0.5], [72, 0.5], [74, 0.5], [76, 0.5]],
    [[78, 0.75], [76, 0.25], [74, 0.5], [72, 0.5]],
    [[71, 0.25], [74, 0.5], [79, 0.25], [76, 0.5], [74, 0.5]],
    [[71, 0.5], [67, 1], [0, 0.5]],
    [[76, 0.25], [76, 0.5], [72, 0.25], [76, 0.5], [79, 0.5]],
    [[81, 0.5], [79, 0.5], [76, 1]],
    [[74, 0.25], [74, 0.5], [71, 0.25], [74, 0.5], [79, 0.5]],
    [[76, 0.5], [74, 0.5], [71, 1]],
    [[69, 0.25], [72, 0.5], [74, 0.25], [78, 0.5], [76, 0.5]],
    [[74, 0.5], [72, 0.5], [69, 0.5], [66, 0.5]],
    [[67, 0.25], [71, 0.5], [74, 0.25], [79, 0.5], [74, 0.5]],
    [[79, 1], [0, 1]],
  ])),
};

export const secondsPerBeat = ({ tempo }: Tune): number => 60 / tempo;

/** The notes that start at or after `from` and before `to`, in beats since the tune began, as it goes round and round. */
export function notesBetween({ beats, notes }: Tune, from: number, to: number): { note: Note; beat: number }[] {
  const found: { note: Note; beat: number }[] = [];
  for (let start = Math.max(0, Math.floor(from / beats)) * beats; start < to; start += beats) {
    for (const note of notes) {
      const beat = start + note.beat;
      if (beat >= from && beat < to) found.push({ note, beat });
    }
  }
  return found;
}
