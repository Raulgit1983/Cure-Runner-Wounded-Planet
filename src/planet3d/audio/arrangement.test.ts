import { describe, expect, it } from 'vitest';
import type { ChapterId, WrittenPhrase, WrittenScore } from '../contracts';
import { midiOf, phraseBeats } from '../game/notation';
import { arrivals, voicingOf, type Layer } from '../scores/band';
import { fourSongs } from '../scores/fourSongs';
import { songs } from '../scores/songs';
import {
  accentAt,
  chordAt,
  isRest,
  pitchesOf,
  placeInEnding,
  placeInSong,
  plays,
  playersDue,
  shortestIn,
  STEPS_PER_BEAT,
  strokesAt,
  untilRest,
  type Place,
  type Stroke
} from './arrangement';

const WHITE = new Set([0, 2, 4, 5, 7, 9, 11]);
const FIVE = new Set([0, 2, 4, 7, 9]);
const EVERYBODY = Number.POSITIVE_INFINITY;
const placeIn = (score: WrittenScore, phrase: WrittenPhrase, at: number): Place => ({
  score, phrase, at, entry: 0, answering: false, open: false
});
/** Every step of a phrase with what the band does on it. */
const stepsOf = (score: WrittenScore, phrase: WrittenPhrase, players = EVERYBODY) =>
  Array.from({ length: phraseBeats(score) * STEPS_PER_BEAT }, (_, step) => {
    const at = step / STEPS_PER_BEAT;
    return { at, strokes: strokesAt(placeIn(score, phrase, at), players, 1) };
  });
const pitchesIn = (strokes: readonly Stroke[]) => strokes.flatMap((stroke) => ('midi' in stroke ? [stroke.midi] : []));

const worlds = Object.values(songs).map((score) => [score.chapter, score] as const);

describe.each(worlds)('the band of %s', (_n, score) => {
  const phrases = Object.values(score.phrases);

  it('has a chord of its own scale under every beat', () => {
    const scale = score.chapter === 'wounded-planet' ? FIVE : WHITE;
    for (const phrase of phrases) {
      for (const note of phrase.notes) expect(scale.has(midiOf(score, note.step) % 12)).toBe(true);
      for (const { at, strokes } of stepsOf(score, phrase)) {
        const { pad, bass, figure } = voicingOf(score, chordAt(score, phrase, at).degree);
        for (const midi of [...pad, bass, ...figure, ...pitchesIn(strokes)]) expect(scale.has(midi % 12), `${midi}`).toBe(true);
      }
    }
  });

  it('keeps everybody in their own place: bass, pad, tune', () => {
    const lowest = Math.min(...phrases.flatMap(({ notes }) => notes.map(({ step }) => midiOf(score, step))));
    for (const degree of new Set(phrases.flatMap(({ chords }) => chords.flat()))) {
      const { bass, pad, figure } = voicingOf(score, degree);
      expect(bass).toBeGreaterThanOrEqual(28);
      expect(bass).toBeLessThanOrEqual(45);
      expect([3, 4]).toContain(pad.length);
      for (const notes of [pad, figure]) expect([...notes].sort((a, b) => a - b)).toEqual(notes);
      expect(pad[0]).toBeGreaterThanOrEqual(50);
      // A tone above the lowest note of the tune at the most, as in the first version.
      expect(pad[pad.length - 1]).toBeLessThanOrEqual(lowest + 2);
    }
  });

  it('starts a chord on every bar line', () => {
    for (const phrase of phrases) {
      expect(chordAt(score, phrase, 0).from).toBe(0);
      expect(chordAt(score, phrase, score.meter).from).toBe(score.meter);
      expect(chordAt(score, phrase, score.meter * 2 - 0.5).to).toBe(score.meter * 2);
    }
  });

  it('moves the pad like a choir: no voice leaps when the chord changes', () => {
    const used = [...new Set(phrases.flatMap((phrase) => phrase.chords.flat()))];
    for (const from of used) {
      for (const to of used) {
        const after = voicingOf(score, to).pad;
        expect(voicingOf(score, from).pad).toHaveLength(after.length);
        voicingOf(score, from).pad.forEach((midi, voice) => expect(Math.abs(midi - after[voice])).toBeLessThanOrEqual(5));
      }
    }
  });

  it('puts a note of the chord under every strong beat, or one that leans on it', () => {
    for (const phrase of phrases) {
      phrase.notes.forEach((note, index) => {
        if (note.at % score.meter !== 0) return;
        const { bass, pad, figure } = voicingOf(score, chordAt(score, phrase, note.at).degree);
        const inside = [bass, ...pad, ...figure].some((midi) => midi % 12 === midiOf(score, note.step) % 12);
        const next = phrase.notes[index + 1];
        expect(inside || Math.abs(next.step - note.step) <= 2, `${phrase.id} ${note.at}`).toBe(true);
      });
    }
  });

  it('leaves room for the written rhythm', () => {
    for (const phrase of phrases) {
      for (const { at, strokes } of stepsOf(score, phrase)) {
        const roles = strokes.map(({ role }) => role);
        const shortest = shortestIn(phrase, Math.floor(at));
        if (isRest(phrase, at)) expect(roles).toEqual(at % 1 ? [] : ['heart']);
        if (shortest === 0.25 && at % 1) expect(roles).toEqual([]);
        if (shortest <= 0.5) expect(roles).not.toContain('figure');
        // Quicker than corcheas: only whispered, and only under a long note.
        if (at % 0.5) {
          expect(roles.every((role) => role === 'shake')).toBe(true);
          if (roles.length) expect(shortest).toBeGreaterThanOrEqual(2);
        }
        if (roles.includes('bell')) expect(phrase.notes.some((note) => note.at === at)).toBe(false);
      }
    }
  });

  it('ends every note of the bass before the next one, the next chord and the next rest', () => {
    for (const players of [2, EVERYBODY]) {
      for (const phrase of phrases) {
        const line = stepsOf(score, phrase, players).flatMap(({ at, strokes }) =>
          strokes.flatMap((stroke) => (stroke.role === 'bass' ? [{ at, beats: stroke.beats }] : []))
        );
        expect(line.length).toBeGreaterThanOrEqual(2);
        line.forEach(({ at, beats }, index) => {
          expect(beats).toBeGreaterThan(0.2);
          expect(at + beats).toBeLessThan(line[index + 1]?.at ?? phraseBeats(score));
          expect(at + beats).toBeLessThanOrEqual(chordAt(score, phrase, at).to);
          expect(beats).toBeLessThanOrEqual(untilRest(score, phrase, at));
        });
      }
    }
  });

  it('comes in one after the other, and is never late for anybody', () => {
    const order = arrivals[score.chapter];
    expect(new Set(order.map(({ layer }) => layer)).size).toBe(order.length);
    expect(playersDue(score, 0, 0, 0)).toBe(1);
    for (const key of ['kept', 'light', 'entry'] as const) {
      order.forEach((arrival, index) => index && expect(arrival[key]).toBeGreaterThanOrEqual(order[index - 1][key]));
    }
    const last = score.chapter === 'chomper' ? 10 : Math.ceil(score.form.length * 0.75);
    expect(playersDue(score, 0, 0, last)).toBe(order.length);
    expect(playersDue(score, 0, 1, 0)).toBe(order.length);
    expect(playersDue(score, 0, 0, 2)).toBeGreaterThanOrEqual(2);
  });
});

/** One bar of a role as it is written: a sign for each quarter of a beat. */
const barOf = (id: ChapterId, name: string, bar: 0 | 1, role: Stroke['role'], players = EVERYBODY) => {
  const score = songs[id];
  const beats = score.meter;
  return stepsOf(score, score.phrases[name], players)
    .filter(({ at }) => at >= bar * beats && at < (bar + 1) * beats)
    .map(({ at, strokes }) => (at % 1 === 0 && at % beats ? ' ' : '') + (strokes.some((stroke) => stroke.role === role) ? 'x' : '.'))
    .join('');
};
const seats = (id: ChapterId, layer: Layer) => arrivals[id].findIndex((arrival) => arrival.layer === layer) + 1;

describe('what plays on which step', () => {
  it('in the first world: the layers of the first version', () => {
    // E G A(blanca): the figure runs, the brushes tick between the steps and on 2 and 4.
    expect(barOf('wounded-planet', 'A1', 0, 'figure')).toBe('x.x. x.x. x.x. x.x.');
    expect(barOf('wounded-planet', 'A1', 0, 'bass')).toBe('x... ..x. ..x. ....');
    expect(barOf('wounded-planet', 'A1', 0, 'knock')).toBe('.... x... .... x...');
    expect(barOf('wounded-planet', 'A1', 0, 'shake')).toBe('x.x. x.x. x.x. x.x.');
    expect(barOf('wounded-planet', 'A1', 1, 'bell')).toBe('.... .... .... x...');
    // Two corcheas, negra, two corcheas, negra: the figure answers on the negras.
    expect(barOf('wounded-planet', 'B1', 0, 'figure')).toBe('.... x.x. .... x.x.');
    // Two chords in a bar: the bass leads from one to the other.
    expect(barOf('wounded-planet', 'A4', 0, 'bass')).toBe('x... ..x. x... ..x.');
    // Before everybody is there the bass holds the whole bar.
    expect(barOf('wounded-planet', 'A1', 0, 'bass', seats('wounded-planet', 'bass'))).toBe('x... .... .... ....');
  });

  it('in the second: a waltz that leaves the first beat to the bass and the third to the silence', () => {
    expect(barOf('moonlight-mountain', 'A1', 0, 'figure')).toBe('..x. x.x. x.x.');
    expect(barOf('moonlight-mountain', 'A1', 0, 'bass')).toBe('x... .... x...');
    expect(barOf('moonlight-mountain', 'A1', 1, 'figure')).toBe('..x. x.x. ....');
    expect(barOf('moonlight-mountain', 'A1', 1, 'bass')).toBe('x... .... ....');
    expect(barOf('moonlight-mountain', 'A1', 1, 'heart')).toBe('x... x... x...');
  });

  it('in the third: the most, and nothing against the semicorcheas', () => {
    expect(barOf('black-forest', 'A1', 0, 'shake')).toBe('x.x. x... xxxx xxxx');
    expect(barOf('black-forest', 'A1', 0, 'figure')).toBe('x.x. .... x.x. x.x.');
    expect(barOf('black-forest', 'A1', 0, 'bass')).toBe('x... .... x... ..x.');
    expect(barOf('black-forest', 'B4', 0, 'shake')).toBe('x... x... x.x. x.x.');
  });

  it('with Chomper: little, and low', () => {
    expect(barOf('chomper', 'M', 0, 'bass')).toBe('x... .... .... ..x.');
    expect(barOf('chomper', 'M', 0, 'figure')).toBe('x... ..x. .... x...');
    expect(barOf('chomper', 'M', 0, 'shake')).toBe('.... .... .... ..x.');
    const count = (id: ChapterId, name: string) =>
      stepsOf(songs[id], songs[id].phrases[name]).reduce((sum, { strokes }) => sum + strokes.length, 0);
    expect(count('chomper', 'M')).toBeLessThan(count('wounded-planet', 'A1') * 0.6);
    expect(count('black-forest', 'C2')).toBeGreaterThan(count('wounded-planet', 'A2'));
  });

  it('keeps the first cycle of the first version: C, A, D, G and home', () => {
    const { phrases, theme } = songs['wounded-planet'];
    const roots = theme.flatMap((id) => phrases[id].chords.flat()).map((degree) => 'CDEFGAB'[degree]);
    expect(roots.join(' ')).toBe('C A D G C A D G C');
  });

  it('knows every note of the first world beforehand, and all are among its five', () => {
    const notes = pitchesOf(songs['wounded-planet']);
    expect(notes.lead).toEqual([60, 62, 64, 67, 69, 72, 74, 76]);
    expect(notes.shadow).toEqual(notes.alone.map((midi) => midi - 12));
    expect(notes.alone).toEqual(notes.lead);
    for (const midi of Object.values(notes).flat()) expect(FIVE.has(midi % 12)).toBe(true);
  });

  it('gives an answer its broken chord, also when there is nothing to repeat', () => {
    const score = songs['wounded-planet'];
    const at = 4 * phraseBeats(score);
    const place = placeInSong(score, at + 0.5, null);
    if (!place) throw new Error('no phrase');
    expect(place).toMatchObject({ answering: true, open: true });
    expect(strokesAt(place, 1, 0).map(({ role }) => role)).toEqual(['figure']);
    expect(placeInSong(score, at, score.phrases.B1)?.open).toBe(false);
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

describe('finding the place', () => {
  it('knows who has a seat', () => {
    expect(plays(songs.chomper, EVERYBODY, 'bell')).toBe(false);
    expect(plays(songs['wounded-planet'], 1, 'pad')).toBe(true);
    expect(plays(songs['wounded-planet'], 1, 'bass')).toBe(false);
  });

  it('knows how long it may hold before a silence', () => {
    const { A1 } = songs['moonlight-mountain'].phrases;
    expect(untilRest(songs['moonlight-mountain'], A1, 3)).toBe(2);
    expect(untilRest(songs['wounded-planet'], songs['wounded-planet'].phrases.A1, 4)).toBe(4);
  });

  it('goes through the four songs and their change of metre', () => {
    expect(placeInEnding(fourSongs, 7.5)?.score.chapter).toBe('wounded-planet');
    expect(placeInEnding(fourSongs, 8)).toMatchObject({ at: 0, entry: 1 });
    expect(placeInEnding(fourSongs, 14)).toMatchObject({ at: 0, entry: 2 });
    expect(placeInEnding(fourSongs, 37.5)?.phrase.id).toBe('A4');
    expect(placeInEnding(fourSongs, 38)).toBeNull();
  });
});
