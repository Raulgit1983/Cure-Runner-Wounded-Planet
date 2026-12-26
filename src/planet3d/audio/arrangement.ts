import type { WrittenPhrase, WrittenScore } from '../contracts';
import { midiOf, phraseBeats } from '../game/notation';
import { arrivals, grooves, voicingOf, type Layer } from '../scores/band';
import type { EndingPart } from '../scores/fourSongs';

/** What the accompaniment plays, as numbers. No sound here. */
export const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Strong on 1, medium on the middle of four, light elsewhere. */
export const heartLevel = (beatInBar: number, meter: number) =>
  beatInBar === 0 ? 1 : meter === 4 && beatInBar === 2 ? 0.8 : 0.4;

/** Degree of the chord under a beat of the phrase, where it starts, and how long it is. */
export const chordAt = (score: Pick<WrittenScore, 'meter'>, phrase: WrittenPhrase, beat: number) => {
  const bar = Math.min(phrase.chords.length - 1, Math.max(0, Math.floor(beat / score.meter)));
  const chords = phrase.chords[bar];
  const length = score.meter / chords.length;
  const index = Math.min(chords.length - 1, Math.max(0, Math.floor((beat - bar * score.meter) / length)));
  const from = bar * score.meter + index * length;
  return { degree: chords[index], from, to: from + length };
};

/**
 * How much weight a note gets from its place, 0..1. The first of a bar leans, the
 * inside of a beam is light: that is what makes four semicorcheas one group and
 * not four equal knocks. A long note off the beat is a syncopation: it leans too.
 */
export const accentAt = (beatInBar: number, beats: number) => {
  const inBeat = Math.round((beatInBar % 1) * 4) % 4;
  if (inBeat === 0) return Math.round(beatInBar) === 0 ? 1 : 0.92;
  if (beats >= 1) return 0.96;
  return inBeat === 2 ? 0.84 : 0.76;
};

export const isRest = (phrase: WrittenPhrase, at: number) => phrase.rests.some((rest) => at >= rest && at < rest + 1);
/** Beats until the next silence of the phrase, or until its end. */
export const untilRest = (score: Pick<WrittenScore, 'meter'>, phrase: WrittenPhrase, at: number) =>
  Math.min(phraseBeats(score), ...phrase.rests.filter((rest) => rest > at)) - at;

/** Where a beat of a chapter falls: in which written phrase, and how far in. */
export interface Place {
  score: WrittenScore;
  phrase: WrittenPhrase;
  at: number;
  /** Two-bar entries gone by since the song began. */
  entry: number;
  /** The world sings here and the path is silent. */
  answering: boolean;
  /** Nobody has a tune here: an answer with nothing to repeat. */
  open: boolean;
}

/**
 * The phrase whose chords sound at a beat of the song. An answer borrows the
 * one it repeats. Before the song and after its last bar there is none.
 */
export const placeInSong = (score: WrittenScore, beat: number, answer: WrittenPhrase | null): Place | null => {
  const length = phraseBeats(score);
  const entry = Math.floor(beat / length);
  if (entry < 0) return null;
  // The encounter goes round and round until it is over.
  const index = score.chapter === 'chomper' ? entry % score.form.length : entry;
  if (index >= score.form.length) return null;
  const id = score.form[index];
  const answering = id === 'R';
  const phrase = answering ? answer ?? score.phrases[score.form[index - 1]] : score.phrases[id];
  return { score, phrase, at: beat - entry * length, entry, answering, open: answering && !answer };
};

export const placeInEnding = (parts: readonly EndingPart[], beat: number): Place | null => {
  for (let entry = parts.length - 1; entry >= 0; entry -= 1) {
    const { score, phrase, from } = parts[entry];
    if (beat < from) continue;
    const at = beat - from;
    return at < phraseBeats(score) ? { score, phrase, at, entry, answering: false, open: false } : null;
  }
  return null;
};

/** The accompaniment is written in quarters of a beat, as the tune is. */
export const STEPS_PER_BEAT = 4;

/**
 * How many players of the band should be there by now. Everybody hears it grow,
 * only a little later, so the song is never bare for somebody who plays badly.
 */
export const playersDue = (score: Pick<WrittenScore, 'chapter'>, kept: number, light: number, entry: number) => {
  const order = arrivals[score.chapter];
  let due = 0;
  while (due < order.length && (kept >= order[due].kept || light >= order[due].light || entry >= order[due].entry)) due += 1;
  return due;
};
export const plays = (score: Pick<WrittenScore, 'chapter'>, players: number, layer: Layer) => {
  const seat = arrivals[score.chapter].findIndex((arrival) => arrival.layer === layer);
  return seat >= 0 && seat < players;
};

/**
 * The shortest head that begins inside this beat of the phrase. Infinity where
 * none does: there the tune holds a long note, or is silent.
 */
export const shortestIn = (phrase: WrittenPhrase, beat: number) =>
  Math.min(
    Number.POSITIVE_INFINITY,
    ...phrase.notes.filter(({ at }) => at >= beat && at < beat + 1).map(({ beats }) => beats)
  );

/** A bell answers the last long note of a phrase, half way through it. `left`: beats that note still has. */
export const bellIn = (phrase: WrittenPhrase) => {
  const held = phrase.notes.filter(({ beats }) => beats >= 2);
  const last = held[held.length - 1];
  if (!last) return null;
  const after = Math.floor(last.beats / 2);
  return { at: last.at + after, left: last.beats - after };
};

/** Something the band does on one step. */
export type Stroke =
  | { role: 'heart' | 'shake' | 'knock'; level: number }
  | { role: 'bass'; midi: number; beats: number }
  | { role: 'figure'; midi: number }
  /** `far`: there is time for its long echo before the tune goes on. */
  | { role: 'bell'; midi: number; far: boolean };

/** How far a note of the bass is from the root of its chord. */
const bassNote = (score: WrittenScore, degree: number, sign: number) => {
  const { bass } = voicingOf(score, degree);
  if (sign === 2) return bass + midiOf(score, degree + 1) - midiOf(score, degree);
  return bass + (sign === 5 ? 7 : sign === 8 ? 12 : 0);
};

/**
 * Everything but tune and pad on one step of a phrase. The written rhythm comes
 * first: in a rest there is only the heart; where the tune runs in semicorcheas
 * the band marks the beat and no more; where it runs in corcheas the figure is
 * silent; and the small steps of the brushes need a long note above them.
 */
export const strokesAt = ({ score, phrase, at, answering, open }: Place, players: number, light: number): Stroke[] => {
  const strokes: Stroke[] = [];
  const inBar = at % score.meter;
  const whole = at % 1 === 0;
  if (whole) strokes.push({ role: 'heart', level: heartLevel(inBar, score.meter) });
  if (isRest(phrase, at)) return strokes;

  const has = (layer: Layer) => plays(score, players, layer);
  const groove = grooves[score.chapter];
  const chord = chordAt(score, phrase, at);
  const shortest = open ? Number.POSITIVE_INFINITY : shortestIn(phrase, Math.floor(at));
  const small = at % 0.5 !== 0;
  const roomFor = whole || (small ? shortest >= 2 : shortest >= 0.5);

  if (has('bass')) {
    const length = chord.to - chord.from;
    const line = has('walk') ? (length === score.meter ? groove.bass : groove.half) : [1];
    const from = (at - chord.from) * STEPS_PER_BEAT;
    const sign = line[from] ?? 0;
    if (sign && roomFor) {
      const next = line.findIndex((other, step) => step > from && other > 0);
      const until = next < 0 ? length : next / STEPS_PER_BEAT;
      const beats = Math.min(until - from / STEPS_PER_BEAT, untilRest(score, phrase, at));
      strokes.push({ role: 'bass', midi: bassNote(score, chord.degree, sign), beats: beats * 0.94 });
    }
  }

  const step = inBar * STEPS_PER_BEAT;
  // An answer is where the world sings: it always has its broken chord.
  const note = groove.figure[step];
  if (note && shortest >= 1 && (has('figure') || answering)) {
    strokes.push({ role: 'figure', midi: voicingOf(score, chord.degree).figure[note - 1] });
  }
  if (roomFor) {
    // The brushes grow with the light, so nobody hears the moment they come in.
    const share = 0.55 + 0.45 * light;
    const shake = has(small ? 'ghost' : 'shake') ? groove.shake[step] : 0;
    const knock = has('knock') ? groove.knock[step] : 0;
    if (shake) strokes.push({ role: 'shake', level: (shake / 10) * share });
    if (knock) strokes.push({ role: 'knock', level: (knock / 10) * share });
  }
  const bell = has('bell') ? bellIn(phrase) : null;
  if (bell?.at === at) {
    strokes.push({ role: 'bell', midi: voicingOf(score, chord.degree).figure[3] + 12, far: open || bell.left >= 2 });
  }
  return strokes;
};

/**
 * Every pitch a world can ask of each instrument, from low to high, so that
 * tables can be computed before the run and never in the middle of it.
 */
export const pitchesOf = (score: WrittenScore) => {
  const phrases = Object.values(score.phrases);
  const tune = phrases.flatMap(({ notes }) => notes.map(({ step }) => midiOf(score, step)));
  const band = { bass: [] as number[], figure: [] as number[], pad: [] as number[], bell: [0, 2, 4, 7].map((step) => midiOf(score, step) + 12) };
  for (const phrase of phrases) {
    for (let at = 0; at < phraseBeats(score); at += 1 / STEPS_PER_BEAT) {
      const place = { score, phrase, at, entry: 0, answering: false, open: false };
      for (const stroke of strokesAt(place, Number.POSITIVE_INFINITY, 1)) if ('midi' in stroke) band[stroke.role].push(stroke.midi);
    }
    // The lone root comes before the bass walks, and an open answer lets the whole figure through.
    for (const degree of phrase.chords.flat()) {
      band.bass.push(voicingOf(score, degree).bass);
      band.figure.push(...voicingOf(score, degree).figure);
      band.pad.push(...voicingOf(score, degree).pad);
    }
  }
  const each = (midis: readonly number[]) => [...new Set(midis)].sort((a, b) => a - b);
  return {
    lead: each(tune),
    shadow: each(tune.map((midi) => midi - 12)),
    alone: each(tune),
    bass: each(band.bass),
    figure: each(band.figure),
    bell: each(band.bell),
    pad: each(band.pad)
  };
};
