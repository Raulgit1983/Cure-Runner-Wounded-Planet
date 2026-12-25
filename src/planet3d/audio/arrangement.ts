import type { WrittenPhrase, WrittenScore } from '../contracts';
import { midiOf, phraseBeats } from '../game/notation';

/** What the accompaniment plays, as numbers. No sound here. */
export const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Strong on 1, medium on the middle of four, light elsewhere. */
export const heartLevel = (beatInBar: number, meter: number) =>
  beatInBar === 0 ? 1 : meter === 4 && beatInBar === 2 ? 0.8 : 0.4;

/** Degree of the chord under a beat of the phrase, and whether it starts there. */
export const chordAt = (score: WrittenScore, phrase: WrittenPhrase, beat: number) => {
  const bar = Math.min(phrase.chords.length - 1, Math.max(0, Math.floor(beat / score.meter)));
  const chords = phrase.chords[bar];
  const length = score.meter / chords.length;
  const inBar = beat - bar * score.meter;
  const index = Math.min(chords.length - 1, Math.max(0, Math.floor(inBar / length)));
  return { degree: chords[index], begins: inBar === index * length, beats: length };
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

/**
 * The phrase whose chords sound at a beat of the song. An answer borrows the
 * one it repeats; after the last bar the home chord stays.
 */
export const phraseUnder = (score: WrittenScore, beat: number, answer: WrittenPhrase | null) => {
  const length = phraseBeats(score);
  let index = Math.floor(beat / length);
  if (index < 0) return null;
  // The encounter goes round and round until it is over.
  if (score.chapter === 'chomper') index %= score.form.length;
  if (index >= score.form.length) return null;
  const id = score.form[index];
  const phrase = id === 'R' ? answer ?? score.phrases[score.form[index - 1]] : score.phrases[id];
  return { phrase, at: beat % length, index, answering: id === 'R' };
};
