import { describe, expect, it } from 'vitest';
import { phraseBeats } from '../game/notation';
import { fourSongs } from '../scores/fourSongs';
import { songs } from '../scores/songs';
import { accentAt, bassOf, chordAt, figureAt, layersAt, placeInEnding, placeInSong, triad, untilRest } from './arrangement';

const WHITE = new Set([0, 2, 4, 5, 7, 9, 11]);

describe.each(Object.values(songs).map((score) => [score.chapter, score] as const))('accompaniment of %s', (_n, score) => {
  it('has a chord of white keys under every beat', () => {
    for (let beat = 0; beat < score.form.length * phraseBeats(score); beat += 1) {
      const under = placeInSong(score, beat, null);
      if (!under) throw new Error('no phrase');
      const { degree } = chordAt(score, under.phrase, under.at);
      const eighths = Array.from({ length: score.meter * 2 }, (_, eighth) => figureAt(score, degree, eighth));
      for (const midi of [...triad(score, degree), bassOf(score, degree), ...eighths]) expect(WHITE.has(midi % 12)).toBe(true);
      expect(bassOf(score, degree)).toBeGreaterThanOrEqual(28);
      expect(bassOf(score, degree)).toBeLessThanOrEqual(47);
    }
  });

  it('starts a chord on every bar line', () => {
    for (const phrase of Object.values(score.phrases)) {
      expect(chordAt(score, phrase, 0).from).toBe(0);
      expect(chordAt(score, phrase, score.meter).from).toBe(score.meter);
      expect(chordAt(score, phrase, score.meter * 2 - 0.5).to).toBe(score.meter * 2);
    }
  });

  it('moves the pad like a choir: no voice leaps when the chord changes', () => {
    const names = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'];
    const used = [...new Set(Object.values(score.phrases).flatMap((phrase) => phrase.chords.flat()))];
    for (const from of used) {
      for (const to of used) {
        const after = triad(score, to);
        triad(score, from).forEach((midi, voice) => {
          expect(Math.abs(midi - after[voice]), `${names[from]} to ${names[to]}`).toBeLessThanOrEqual(5);
        });
      }
    }
  });

  it('puts a note of the chord under every strong beat, or one that leans on it', () => {
    // A note outside the triad on the first beat must be its seventh or its fourth or
    // step to a chord note next: nothing a singer would not resolve.
    for (const phrase of Object.values(score.phrases)) {
      phrase.notes.forEach((note, index) => {
        if (note.at % score.meter !== 0) return;
        const { degree } = chordAt(score, phrase, note.at);
        const inside = (step: number) => [0, 2, 4].includes((((step - degree) % 7) + 7) % 7);
        const next = phrase.notes[index + 1];
        const seventh = (((note.step - degree) % 7) + 7) % 7 === 6;
        expect(inside(note.step) || seventh || Math.abs(next.step - note.step) <= 2).toBe(true);
      });
    }
  });
});

describe('the weight of a note', () => {
  it('makes a beam one group: its first head leans, the inside is light', () => {
    const four = [0, 0.25, 0.5, 0.75].map((at) => accentAt(1 + at, 0.25));
    expect(four[0]).toBe(Math.max(...four));
    expect(accentAt(0, 1)).toBeGreaterThan(accentAt(1, 1));
    // The long note of corchea, negra, corchea begins off the beat and leans.
    expect(accentAt(0.5, 1)).toBeGreaterThan(accentAt(0.5, 0.5));
    // Nothing is ever so light that it could be taken for a missed note.
    for (const value of four) expect(value).toBeGreaterThan(0.7);
  });
});

describe('the band', () => {
  it('comes in with what is caught, and is never late for anybody', () => {
    const count = (kept: number, entry: number) => Object.values(layersAt(kept, entry)).filter(Boolean).length;
    expect(count(0, 0)).toBe(0);
    for (let kept = 1; kept < 9; kept += 1) expect(count(kept, 0)).toBeGreaterThanOrEqual(count(kept - 1, 0));
    expect(count(5, 0)).toBe(4);
    expect(count(0, 12)).toBe(4);
  });

  it('knows how long it may hold before a silence', () => {
    const { A1 } = songs['moonlight-mountain'].phrases;
    expect(untilRest(songs['moonlight-mountain'], A1, 3)).toBe(2);
    expect(untilRest(songs['wounded-planet'], songs['wounded-planet'].phrases.A1, 4)).toBe(4);
  });

  it('finds its place in the four songs, through a change of metre', () => {
    expect(placeInEnding(fourSongs, 7.5)?.score.chapter).toBe('wounded-planet');
    expect(placeInEnding(fourSongs, 8)).toMatchObject({ at: 0, entry: 1 });
    expect(placeInEnding(fourSongs, 14)).toMatchObject({ at: 0, entry: 2 });
    expect(placeInEnding(fourSongs, 37.5)?.phrase.id).toBe('A4');
    expect(placeInEnding(fourSongs, 38)).toBeNull();
  });
});
