import type { ChapterId, PlannedLeap, WrittenPhrase, WrittenScore } from '../contracts';
import { notesOf, parsePhrase } from '../game/notation';

/**
 * The songs, note by note. Written for this game. Every bar is full, every note
 * can be reached with one jump, and the numbers are steps above the home note.
 *
 * [bars, chords by degree, leaps as [beat of the top, what is under it], extras]
 */
type Leap = readonly [number] | readonly [number, 'thorns' | 'snag'];
type Line = readonly [string, string, readonly Leap[], { ledge?: readonly [number, number]; crowns?: readonly number[] }?];

const DEGREES: Record<string, number> = { i: 0, ii: 1, iii: 2, iv: 3, v: 4, vi: 5, vii: 6 };

interface Draft extends Omit<WrittenScore, 'phrases' | 'form' | 'theme'> {
  lines: Record<string, Line>;
  form: string;
  theme: string;
}

const write = ({ lines, form, theme, ...rest }: Draft): WrittenScore => {
  const phrases: Record<string, WrittenPhrase> = {};
  for (const [id, [bars, chords, leaps, extra]] of Object.entries(lines)) {
    const marks = parsePhrase(bars, rest.meter);
    phrases[id] = {
      id,
      slot: id.toUpperCase(),
      marks,
      notes: notesOf(marks),
      rests: marks.filter((mark) => mark.symbol === 'r').map((mark) => mark.at),
      chords: chords.split('|').map((bar) => bar.trim().split(/\s+/).map((name) => DEGREES[name.toLowerCase()])),
      leaps: leaps.map(([top, hazard]): PlannedLeap => ({ top, hazard })),
      crowns: extra?.crowns ?? [],
      ledge: extra?.ledge
    };
  }
  return { ...rest, phrases, form: form.split(' '), theme: theme.split(' ') };
};

/**
 * C major with five notes only (C D E G A), 4/4: E G A, G E D, one breath in and
 * one out. No F and no B anywhere, so whatever sounds together fits. Each part
 * opens the tune a little higher: up to C, then D, then E. The bass goes round
 * C, A, D, G and comes home at the end of each part.
 */
const woundedPlanet = write({
  chapter: 'wounded-planet', mode: 0, root: 60, bpm: 112, meter: 4, beatsPerLap: 30,
  lines: {
    A1: ['q2 q4 h5 | q4 q2 h1', 'I | vi', []],
    A2: ['q2 q4 h7 | w4', 'ii | V', [[2]]],
    A3: ['q1 q2 h4 | q4 q5 h7', 'I | vi', [[6, 'thorns']]],
    A4: ['q5 q4 q2 q1 | w0', 'ii V | I', []],
    B1: ['ee(0,1) q2 ee(1,2) q4 | h5 h4', 'I | vi', []],
    B2: ['ee(5,4) q2 ee(4,2) q0 | h1 h4', 'ii | V', [[7, 'thorns']]],
    B3: ['q4 ee(4,5) h7 | ee(5,4) q2 h4', 'I | vi', [[2, 'thorns']]],
    B4: ['q4 ee(4,5) h8 | ee(4,2) q1 h0', 'ii | V I', [[2, 'snag']], { crowns: [6] }],
    a1: ['q2 ee(2,4) h5 | q4 ee(4,2) h1', 'I | vi', [[3, 'thorns']]],
    a2: ['ee(2,4) q5 h7 | w4', 'ii | V', [[2, 'thorns']]],
    a3: ['q1 ee(1,2) h4 | ee(4,4) q5 h9', 'I | vi', [[6, 'snag']]],
    a4: ['q5 ee(5,4) q2 q1 | w0', 'ii V | I', []]
  },
  form: 'A1 A2 A3 A4 R B1 B2 B3 B4 R a1 a2 a3 a4 R B1 B2 B3 B4 a3 a4',
  theme: 'A1 A2 A3 A4'
});

/** F lydian, 3/4. A slow descent through the bright fourth, then silence. */
const moonlightMountain = write({
  chapter: 'moonlight-mountain', mode: 3, root: 65, bpm: 120, meter: 3, beatsPerLap: 30,
  lines: {
    A1: ['h4 q3 | q2 q4 r', 'I | I', []],
    A2: ['h4 q3 | H2', 'I | iii', []],
    A3: ['q0 q2 q4 | H7', 'I | I', [[3, 'thorns']]],
    A4: ['q5 q1 r | H0', 'II | I', []],
    C1: ['q0 q2 r | q4 q2 r', 'I | iii', [[2, 'thorns']]],
    C2: ['q1 q3 r | H5', 'II | II', [[2, 'thorns']]],
    C3: ['q0 q2 r | q4 q5 r', 'I | vi', [[2, 'snag'], [5, 'thorns']]],
    C4: ['ee(5,4) q3 q1 | H0', 'II | I', []],
    B1: ['e0 q2 e2 q4 | h4 r', 'I | iii', [[5, 'thorns']]],
    B2: ['e0 q2 e2 q5 | H4', 'vi | V', []],
    B3: ['q7 ee(6,5) q6 | h4 r', 'vi | V', [[0]], { ledge: [-0.1, 2.8] }],
    B4: ['q7 ee(8,7) q5 | H4', 'vi | V', [[0]], { ledge: [-0.1, 2.8] }],
    a1: ['h4 q3 | ee(2,3) q4 r', 'I | I', [[5, 'thorns']]],
    a2: ['ee(4,5) q4 q3 | H2', 'I | iii', [], { crowns: [3] }],
    a3: ['q0 ee(1,2) q4 | H7', 'I | I', [[3, 'snag']]],
    a4: ['ee(5,3) q1 r | H0', 'II | I', [[2, 'thorns']]]
  },
  form: 'A1 A2 A3 A4 R C1 C2 C3 C4 R B1 B2 B3 B4 R a1 a2 a3 a4 R B1 B2 B3 B4 a3 A4',
  theme: 'A1 A2 A3 A4'
});

/** D dorian, 4/4. One step, then a rustle. */
const blackForest = write({
  chapter: 'black-forest', mode: 1, root: 62, bpm: 104, meter: 4, beatsPerLap: 28,
  lines: {
    A1: ['q0 ssss(0,1,2,3) h4 | q3 ee(2,1) h0', 'i | VII i', []],
    A2: ['q0 ssss(0,1,2,3) h4 | q3 ee(4,3) h1', 'i | IV VII', [[7, 'thorns']]],
    A3: ['ee(4,4) ee(5,6) h7 | q5 q4 h2', 'i | IV i', [[2, 'thorns']]],
    A4: ['ssss(4,3,2,1) q0 q2 q1 | w0', 'i VII | i', []],
    C1: ['h0 h4 | q3 q2 r q1', 'i | VII', [[6, 'snag']]],
    C2: ['h0 h7 | w4', 'i | v', [[2, 'thorns']], { crowns: [6] }],
    C3: ['h7 ssss(7,6,5,4) q5 | h4 h2', 'i IV | i', [[0]], { ledge: [-0.1, 3.8] }],
    C4: ['ee(4,2) ee(3,1) q2 q1 | w0', 'i VII | i', []],
    B1: ['ess(0,0,1) q2 ess(2,2,3) q4 | h4 r q2', 'i | v i', [[6, 'thorns']]],
    B2: ['ess(4,4,3) q2 ess(3,3,2) q1 | h0 h4', 'i VII | i', [], { crowns: [4] }],
    B3: ['sse(0,1,2) sse(1,2,3) sse(2,3,4) q4 | h7 h4', 'i | i', [[4, 'snag']]],
    B4: ['ssss(4,3,2,1) ssss(3,2,1,0) q1 q3 | w0', 'i VII | i', []],
    // Home again, with the gallop learnt on the way.
    a1: ['ess(0,0,0) ssss(0,1,2,3) h4 | q3 ee(2,1) h0', 'i | VII i', []],
    a2: ['ess(0,0,0) ssss(0,1,2,3) h4 | q3 ee(4,3) h1', 'i | IV VII', [[7, 'thorns']]],
    a3: ['ee(4,4) ee(5,6) h7 | q5 q4 h2', 'i | IV i', [[2, 'snag'], [7, 'thorns']]]
  },
  form: 'A1 A2 A3 A4 R C1 C2 C3 C4 R B1 B2 B3 B4 R a1 a2 a3 A4',
  theme: 'A1 A2 A3 A4'
});

/**
 * E phrygian. One cycle of the encounter lasts 4.9 s, which is two bars at this
 * tempo. Its six notes are the six that Chomper gives back, in order.
 */
const chomper = write({
  chapter: 'chomper', mode: 2, root: 52, bpm: (60 * 8) / 4.9, meter: 4, beatsPerLap: 30,
  lines: { M: ['q9 q8 h7 | q11 q12 h11', 'i | III', []] },
  form: 'M',
  theme: 'M'
});

export const songs: Readonly<Record<ChapterId, WrittenScore>> = {
  'wounded-planet': woundedPlanet,
  'moonlight-mountain': moonlightMountain,
  'black-forest': blackForest,
  chomper
};
