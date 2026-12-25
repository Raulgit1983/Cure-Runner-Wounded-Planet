import { describe, expect, it } from 'vitest';
import { songs } from '../scores/songs';
import { bassOf, chordAt, phraseUnder, triad } from './arrangement';

const WHITE = new Set([0, 2, 4, 5, 7, 9, 11]);

describe.each(Object.values(songs).map((score) => [score.chapter, score] as const))('accompaniment of %s', (_n, score) => {
  it('has a chord of white keys under every beat', () => {
    for (let beat = 0; beat < score.form.length * score.meter * 2; beat += 1) {
      const under = phraseUnder(score, beat, null);
      if (!under) throw new Error('no phrase');
      const { degree } = chordAt(score, under.phrase, under.at);
      for (const midi of [...triad(score, degree), bassOf(score, degree)]) expect(WHITE.has(midi % 12)).toBe(true);
      expect(bassOf(score, degree)).toBeGreaterThanOrEqual(28);
      expect(bassOf(score, degree)).toBeLessThanOrEqual(47);
    }
  });

  it('starts a chord on every bar line', () => {
    for (const phrase of Object.values(score.phrases)) {
      expect(chordAt(score, phrase, 0).begins).toBe(true);
      expect(chordAt(score, phrase, score.meter).begins).toBe(true);
    }
  });
});
