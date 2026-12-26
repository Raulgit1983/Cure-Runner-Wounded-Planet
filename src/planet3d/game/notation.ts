import type { Mark, Meter, NoteValue, SymbolId, WrittenNote, WrittenScore } from '../contracts';

/**
 * How the music is written. Everything is counted in beats (a negra is one);
 * every offset is a multiple of a quarter of a beat and exact in binary.
 */
export interface SymbolSpec {
  beats: number;
  /** Heads of the symbol: when each one falls and how long it lasts. */
  heads: ReadonlyArray<{ at: number; beats: number }>;
  head: 'full' | 'open' | 'whole' | 'none';
  dotted: boolean;
  flags: 0 | 1;
  /** Ranges of heads under each beam, inclusive. The first is the main beam. */
  beams: ReadonlyArray<readonly [number, number]>;
}

const single = (beats: number, head: SymbolSpec['head'], extra: Partial<SymbolSpec> = {}): SymbolSpec => ({
  beats,
  heads: [{ at: 0, beats }],
  head,
  dotted: false,
  flags: 0,
  beams: [],
  ...extra
});
const beamed = (lengths: readonly number[], beams: SymbolSpec['beams']): SymbolSpec => {
  let at = 0;
  const heads = lengths.map((beats) => {
    const head = { at, beats };
    at += beats;
    return head;
  });
  return { beats: 1, heads, head: 'full', dotted: false, flags: 0, beams };
};

export const symbols: Readonly<Record<SymbolId, SymbolSpec>> = {
  q: single(1, 'full'),
  h: single(2, 'open'),
  H: single(3, 'open', { dotted: true }),
  w: single(4, 'whole'),
  e: single(0.5, 'full', { flags: 1 }),
  ee: beamed([0.5, 0.5], [[0, 1]]),
  ssss: beamed([0.25, 0.25, 0.25, 0.25], [[0, 3], [0, 3]]),
  ess: beamed([0.5, 0.25, 0.25], [[0, 2], [1, 2]]),
  sse: beamed([0.25, 0.25, 0.5], [[0, 2], [0, 1]]),
  r: { beats: 1, heads: [], head: 'none', dotted: false, flags: 0, beams: [] }
};

const VALUES: ReadonlyArray<readonly [number, NoteValue]> = [
  [4, 'whole'],
  [3, 'dotted-half'],
  [2, 'half'],
  [1, 'quarter'],
  [0.5, 'eighth'],
  [0.25, 'sixteenth']
];
export const valueOf = (beats: number): NoteValue => {
  const found = VALUES.find(([length]) => length === beats);
  if (!found) throw new Error(`No note lasts ${beats} beats.`);
  return found[1];
};

/**
 * Reads two bars such as `q0 ee(0,1) h4 | q3 r h2`: a symbol and its scale step
 * (one per head for a beamed group). Throws on an unknown symbol, a bar that is
 * not exactly full, or a beam that does not start on a beat.
 */
export const parsePhrase = (text: string, meter: Meter): Mark[] => {
  const marks: Mark[] = [];
  text.split('|').forEach((bar, index) => {
    let at = index * meter;
    for (const token of bar.trim().split(/\s+/)) {
      const match = /^(ee|ssss|ess|sse|[qhHwer])(?:\(([\d,]+)\)|(\d+))?$/.exec(token);
      if (!match) throw new Error(`Unreadable symbol "${token}" in "${text}".`);
      const symbol = match[1] as SymbolId;
      const spec = symbols[symbol];
      const steps = (match[2] ?? match[3] ?? '').split(',').filter(Boolean).map(Number);
      if (steps.length !== spec.heads.length) throw new Error(`"${token}" needs ${spec.heads.length} steps.`);
      if (symbol !== 'e' && symbol !== 'q' && at % 1 !== 0) throw new Error(`"${token}" is off the beat in "${text}".`);
      marks.push({ symbol, at, steps });
      at += spec.beats;
    }
    if (at !== (index + 1) * meter) throw new Error(`Bar ${index + 1} of "${text}" is not full.`);
  });
  return marks;
};

export const notesOf = (marks: readonly Mark[]): WrittenNote[] =>
  marks.flatMap(({ symbol, at, steps }, mark) =>
    symbols[symbol].heads.map((head, index) => ({
      at: at + head.at,
      beats: head.beats,
      value: valueOf(head.beats),
      step: steps[index],
      mark,
      head: index
    }))
  );

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const white = (index: number) => MAJOR[((index % 7) + 7) % 7] + 12 * Math.floor(index / 7);

/** The seven white keys starting from the world's home note. */
export const midiOf = (score: Pick<WrittenScore, 'mode' | 'root'>, step: number) =>
  score.root + white(score.mode + step) - white(score.mode);

export const STEP_HEIGHT = 0.26;
export const HOME_HEIGHT = 0.62;
/** Height is a staff: centre of the head above the ground. */
export const heightOfStep = (step: number) => HOME_HEIGHT + STEP_HEIGHT * step;

/** Beats per phrase and per answer: always two bars. */
export const phraseBeats = (score: Pick<WrittenScore, 'meter'>) => score.meter * 2;

/** Later than this after its beat, a head is gone. In beats. */
export const LATE_LIMIT = 0.22;
/** Up to here a long note still sounds at once, a little shortened. */
const JUST_LATE = 0.06;

/**
 * When and for how long a head sounds if it is touched at `touch`. An early
 * touch waits for the written beat. A late one still ends on time: a negra or a
 * longer note joins the grid, a corchea or a semicorchea sounds at once, or it
 * would take the place of the next one. Whatever lights up is heard: never for
 * less than half of its value, the least that can still be told from a click.
 */
export const soundingOf = (note: { beat: number; beats: number }, touch: number): { beat: number; beats: number } => {
  const late = touch - note.beat;
  if (late <= 0) return { beat: note.beat, beats: note.beats };
  const beat = late <= JUST_LATE || note.beats < 1 ? touch : note.beat + 0.25;
  return { beat, beats: Math.max(note.beat + note.beats - beat, note.beats / 2) };
};
