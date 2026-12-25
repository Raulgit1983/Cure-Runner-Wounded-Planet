/**
 * The planet's song as data: an original tune in C major pentatonic
 * (C D E G A), so whichever note arrives next always fits the chord under it.
 * Pitches are MIDI numbers. No audio here; `planetMusic.ts` plays it.
 */
export const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, G: 7, A: 9 };
const line = (text: string) =>
  text
    .trim()
    .split(/\s+/)
    .map((name) => 12 * (Number(name[1]) + 1) + NAMES[name[0]]);

/** One pitch per collected note. Each movement opens the tune a little higher. */
export const melody: readonly number[] = line(`
  E4 G4 A4 G4  E4 D4 C4 D4
  E4 G4 A4 C5  A4 G4 E4 G4
  D4 E4 G4 A4  G4 E4 D4 C4

  G4 A4 C5 D5  C5 A4 G4 A4
  C5 D5 E5 D5  C5 A4 C5 G4
  A4 C5 D5 E5  D5 C5 A4 G4

  C5 D5 E5 G5  E5 D5 C5 D5
  E5 G5 A5 G5  E5 D5 E5 C5
  D5 E5 G5 A5  G5 E5 D5 E5
`);

/** The tune keeps going round its last movement if more notes are needed. */
export const melodyNote = (index: number) =>
  index < melody.length ? melody[index] : melody[48 + ((index - 48) % 24)];

export interface Chord {
  bass: number;
  pad: readonly [number, number, number];
  arp: readonly number[];
}

/** One bar each. Everything stays inside the five notes of the scale. */
export const chords: readonly Chord[] = [
  { bass: 36, pad: [52, 55, 62], arp: [60, 64, 67, 72] },
  { bass: 33, pad: [52, 57, 60], arp: [57, 64, 69, 72] },
  { bass: 38, pad: [50, 57, 60], arp: [62, 67, 69, 74] },
  { bass: 31, pad: [50, 55, 57], arp: [62, 67, 72, 74] }
];

export const chordAtBar = (bar: number) => chords[((bar % chords.length) + chords.length) % chords.length];

export type Voice = 'heart' | 'bass' | 'tick' | 'arp' | 'clap' | 'bell';

export interface ScoreEvent {
  voice: Voice;
  midi: number;
  /** 0..1 inside that voice's own range. */
  level: number;
  beats: number;
}

export const STEPS_PER_BEAT = 4;

const fadeIn = (light: number, from: number, to: number) =>
  Math.min(1, Math.max(0, (light - from) / (to - from)));

/**
 * What sounds on one sixteenth. Layers enter as the light grows: the heart is
 * there from the first step, then bass, ticks, a running figure, and at dawn
 * claps and bells.
 */
export const scoreAt = (step: number, light: number, resting = false): ScoreEvent[] => {
  const events: ScoreEvent[] = [];
  const bar = Math.floor(step / (STEPS_PER_BEAT * 4));
  const inBar = ((step % 16) + 16) % 16;
  const chord = chordAtBar(bar);
  const add = (voice: Voice, midi: number, level: number, beats: number) => {
    if (level > 0.02) events.push({ voice, midi, level, beats });
  };

  if (inBar === 0) add('heart', 36, 1, 0.5);
  if (inBar === 3 && (resting || light < 0.27)) add('heart', 33, 0.5, 0.4);
  if (resting) {
    if (inBar === 0 && bar % 2 === 0) add('bell', chord.arp[3] + 12, 0.5, 3);
    if (inBar === 8 && bar % 2 === 1) add('bell', chord.arp[2] + 12, 0.35, 3);
    return events;
  }
  if (inBar === 8) add('heart', 36, 0.85, 0.5);
  if (inBar % 8 === 4) add('heart', 36, 0.75 * fadeIn(light, 0.24, 0.34), 0.4);

  const bass = fadeIn(light, 0.08, 0.2);
  if (inBar === 0) add('bass', chord.bass, bass, 1.4);
  if (inBar === 6) add('bass', chord.bass + 12, bass * 0.6, 0.45);
  if (inBar === 10) add('bass', chord.bass, bass * 0.85, 0.9);
  if (inBar === 14 && light > 0.6) add('bass', chord.bass + 12, 0.6, 0.4);

  const tick = fadeIn(light, 0.16, 0.32);
  if (inBar % 4 === 2) add('tick', 0, tick, 0.12);
  if (inBar % 4 === 0) add('tick', 0, tick * 0.35, 0.08);
  if (inBar % 2 === 1) add('tick', 0, 0.28 * fadeIn(light, 0.56, 0.68), 0.06);

  const arp = fadeIn(light, 0.27, 0.42);
  if (inBar % 2 === 0) {
    const order = [0, 2, 1, 3, 2, 1, 3, 2];
    add('arp', chord.arp[order[inBar / 2]], arp * (inBar % 4 === 0 ? 0.9 : 0.62), 0.4);
  }

  if (inBar === 4 || inBar === 12) add('clap', 0, fadeIn(light, 0.57, 0.66), 0.15);
  if (light > 0.58 && inBar === 0 && bar % 2 === 0) add('bell', chord.arp[3] + 12, 0.7, 2);
  return events;
};

/** Beats from the start of the finale, MIDI pitch. The tune, gone home. */
export const finaleLine: ReadonlyArray<readonly [number, number]> = [
  [0, 72], [0.5, 76], [1, 79], [1.5, 81], [2, 79], [3, 84],
  [4, 88], [5, 86], [6, 84]
];
