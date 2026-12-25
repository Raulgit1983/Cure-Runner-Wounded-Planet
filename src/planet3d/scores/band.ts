import type { ChapterId, WrittenScore } from '../contracts';

/**
 * What the band of each world plays under the tune: its chords, its groove and
 * the order in which the players come in. Data only; `audio/arrangement.ts`
 * reads it.
 */
export interface Voicing {
  bass: number;
  /** Three or four held notes, from low to high. */
  pad: readonly number[];
  /** The broken chord, from low to high. */
  figure: readonly [number, number, number, number];
}

const KEYS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** Notes by name, C4 being the middle one: 60. */
const keys = (names: string) => names.split(' ').map((name) => 12 * (Number(name[1]) + 1) + KEYS[name[0]]);

type Chords = Partial<Record<(typeof NAMES)[number], readonly [string, string, string]>>;
const NAMES = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'] as const;
const voicings = (chords: Chords): ReadonlyArray<Voicing | undefined> =>
  NAMES.map((name) => {
    const written = chords[name];
    if (!written) return undefined;
    const [bass, pad, figure] = written.map(keys);
    return { bass: bass[0], pad, figure: figure as unknown as Voicing['figure'] };
  });

/** [bass, pad, figure] of each chord a world uses. */
const harmony: Readonly<Record<ChapterId, ReturnType<typeof voicings>>> = {
  // Fourths and seconds, all inside C D E G A.
  'wounded-planet': voicings({
    i: ['C2', 'E3 G3 D4', 'C4 E4 G4 C5'],
    vi: ['A1', 'E3 A3 C4', 'A3 E4 A4 C5'],
    ii: ['D2', 'D3 A3 C4', 'D4 G4 A4 D5'],
    v: ['G1', 'D3 G3 A3', 'D4 G4 C5 D5']
  }),
  // Sevenths and ninths; the bright fourth of the mode, B, rings on top of home.
  'moonlight-mountain': voicings({
    i: ['F2', 'E3 G3 A3 C4', 'A3 C4 E4 B4'],
    ii: ['G2', 'D3 F3 A3 B3', 'G3 B3 D4 A4'],
    iii: ['A1', 'E3 G3 A3 D4', 'A3 C4 E4 G4'],
    v: ['C2', 'E3 G3 B3 D4', 'G3 C4 E4 D5'],
    vi: ['D2', 'F3 A3 C4 E4', 'A3 D4 F4 C5']
  }),
  // From i to iv only one voice of the pad moves, C to B: the sixth of the mode.
  'black-forest': voicings({
    i: ['D2', 'D3 F3 A3 C4', 'A3 D4 F4 B4'],
    iv: ['G1', 'D3 F3 A3 B3', 'G3 D4 F4 B4'],
    v: ['A1', 'E3 G3 A3 C4', 'A3 E4 G4 C5'],
    vii: ['C2', 'E3 G3 B3 D4', 'G3 C4 E4 B4']
  }),
  // Hollow, with the dark second of the mode, F, close to home.
  chomper: voicings({
    i: ['E1', 'E3 B3 D4', 'E3 B3 F4 B4'],
    iii: ['G1', 'D3 G3 B3', 'G3 D4 F4 B4']
  })
};

export const voicingOf = (score: Pick<WrittenScore, 'chapter'>, degree: number): Voicing => {
  const voicing = harmony[score.chapter][degree];
  if (!voicing) throw new Error(`${score.chapter} has no chord on degree ${degree}.`);
  return voicing;
};

/**
 * One bar, four signs to a beat. A dot is nothing. In `shake` and `knock` the
 * number is how loud, in tenths. In `figure` it is which note of the broken
 * chord, 1 to 4. In the bass 1 is the root, 2 the next step of the scale, 5 the
 * fifth and 8 the octave; `half` is used when a bar has two chords.
 */
interface WrittenGroove {
  bass: string;
  half: string;
  figure: string;
  shake: string;
  knock: string;
}
export type Groove = Readonly<Record<keyof WrittenGroove, readonly number[]>>;
const groove = (written: WrittenGroove): Groove => {
  const read = (bar: string) => [...bar.replaceAll(' ', '')].map((sign) => (sign === '.' ? 0 : Number(sign)));
  return {
    bass: read(written.bass),
    half: read(written.half),
    figure: read(written.figure),
    shake: read(written.shake),
    knock: read(written.knock)
  };
};

export const grooves: Readonly<Record<ChapterId, Groove>> = {
  // Simple and warm.
  'wounded-planet': groove({
    bass: '1... ..8. ..1. ....',
    half: '1... ..8.',
    figure: '1.3. 2.4. 3.2. 4.3.',
    shake: '2.7. 2.5. 2.7. 2.5.',
    knock: '.... 7... .... 8...'
  }),
  // A waltz that floats: the first beat belongs to the bass alone.
  'moonlight-mountain': groove({
    bass: '1... .... 5...',
    half: '1... ..',
    figure: '..1. 2.4. 3.2.',
    shake: '.... ..5. ..6.',
    knock: '.... 3... 4...'
  }),
  // The busiest: the figure leans on 3 + 3 + 2 corcheas, the brushes whisper between.
  'black-forest': groove({
    bass: '1... ..1. 5... ..8.',
    half: '1... ..5.',
    figure: '1.3. 2.1. 3.2. 1.4.',
    shake: '3272 3262 3272 3262',
    knock: '.... 8... ..3. 8...'
  }),
  // Low and spare.
  chomper: groove({
    bass: '1... .... .... ..2.',
    half: '1... ....',
    figure: '1... ..2. .... 3...',
    shake: '.... .... .... ..6.',
    knock: '.... .... .... 7...'
  })
};

/**
 * `walk`: the bass also moves inside the bar. `ghost`: the smallest steps of the
 * brushes, only under long notes. `bell`: answers a long note of the tune.
 */
export type Layer = 'pad' | 'bass' | 'walk' | 'figure' | 'shake' | 'ghost' | 'knock' | 'bell';

/**
 * Who comes in, in order: after so many whole phrases, or with so much light,
 * or at the latest at that two-bar entry of the song, for somebody who catches
 * little. In the encounter, heads that came back and rounds.
 */
export interface Arrival {
  layer: Layer;
  kept: number;
  light: number;
  entry: number;
}
const order = (...rows: ReadonlyArray<readonly [Layer, number, number, number]>): readonly Arrival[] =>
  rows.map(([layer, kept, light, entry]) => ({ layer, kept, light, entry }));
const NEVER = Number.POSITIVE_INFINITY;

export const arrivals: Readonly<Record<ChapterId, readonly Arrival[]>> = {
  'wounded-planet': order(
    ['pad', 0, 0, 0],
    ['bass', 1, 0.08, 2],
    ['shake', 2, 0.16, 4],
    ['figure', 3, 0.27, 5],
    ['walk', 5, 0.4, 8],
    ['knock', 8, 0.57, 11],
    ['bell', NEVER, 0.66, 14]
  ),
  'moonlight-mountain': order(
    ['pad', 0, 0, 0],
    ['bass', 1, 0.08, 2],
    ['figure', 2, 0.16, 4],
    ['bell', 4, 0.3, 7],
    ['shake', 6, 0.42, 10],
    ['walk', 8, 0.54, 13],
    ['knock', NEVER, 0.68, 17]
  ),
  'black-forest': order(
    ['pad', 0, 0, 0],
    ['bass', 1, 0.06, 1],
    ['shake', 2, 0.12, 3],
    ['figure', 3, 0.2, 4],
    ['knock', 4, 0.3, 6],
    ['walk', 5, 0.4, 8],
    ['ghost', 8, 0.54, 11],
    ['bell', NEVER, 0.68, 14]
  ),
  chomper: order(
    ['pad', 0, 0, 0],
    ['bass', 1, 0.16, 1],
    ['knock', 2, 0.33, 3],
    ['walk', 3, 0.5, 5],
    ['shake', 4, 0.66, 7],
    ['figure', 5, 0.83, 9]
  )
};
