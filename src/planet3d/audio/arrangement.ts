import type { Meter, WrittenPhrase, WrittenScore } from '../contracts';
import { midiOf, phraseBeats } from '../game/notation';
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

/** The triad on that degree, close together and below the tune. */
export const triad = (score: WrittenScore, degree: number): [number, number, number] => {
  const low = degree > 3 ? degree - 7 : degree;
  return [midiOf(score, low) - 12, midiOf(score, low + 2) - 12, midiOf(score, low + 4) - 12];
};

export const bassOf = (score: WrittenScore, degree: number) => {
  const midi = midiOf(score, degree) - 24;
  return midi > 47 ? midi - 12 : midi;
};

/** The broken chord of answers and endings, one corchea at a time: up and back. */
const FIGURE: Record<Meter, readonly number[]> = { 3: [0, 1, 2, 3, 2, 1], 4: [0, 2, 1, 2, 3, 2, 1, 2] };
export const figureAt = (score: WrittenScore, degree: number, eighth: number) => {
  const line = FIGURE[score.meter];
  const [low, middle, high] = triad(score, degree);
  return [low, middle, high, low + 12][line[eighth % line.length]] + 12;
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
  return { score, phrase, at: beat - entry * length, entry, answering };
};

export const placeInEnding = (parts: readonly EndingPart[], beat: number): Place | null => {
  for (let entry = parts.length - 1; entry >= 0; entry -= 1) {
    const { score, phrase, from } = parts[entry];
    if (beat < from) continue;
    const at = beat - from;
    return at < phraseBeats(score) ? { score, phrase, at, entry, answering: false } : null;
  }
  return null;
};

/** Which voices of the accompaniment are there. */
export interface Layers {
  pad: boolean;
  bass: boolean;
  /** A soft tap on the light beats. */
  tap: boolean;
  /** The bass also answers in the middle of a long bar. */
  walk: boolean;
}
export const ALL_LAYERS: Layers = { pad: true, bass: true, tap: true, walk: true };

/**
 * The band comes in as the song is put together: one voice for each phrase
 * caught whole. Everybody hears it grow, only a little later, so the song is
 * never bare for somebody who plays badly.
 */
export const layersAt = (kept: number, entry: number): Layers => ({
  pad: kept >= 1 || entry >= 2,
  bass: kept >= 2 || entry >= 4,
  tap: kept >= 3 || entry >= 8,
  walk: kept >= 5 || entry >= 12
});
