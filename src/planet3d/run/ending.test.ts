import { describe, expect, it } from 'vitest';
import type { WrittenScore } from '../contracts';
import { createCourse } from '../game/course';
import { symbols } from '../game/notation';
import { createSongMemory } from '../scores/songMemory';
import { songs } from '../scores/songs';
import { cardIsDue, ENDING, hasteAfterTap, LAST_STRETCH, orbitOf, paceOfEnding, stretchOf, type Haste, type Taken } from './ending';

const runs = [songs['wounded-planet'], songs['moonlight-mountain'], songs['black-forest']];
const cases = runs.map((score) => [score.chapter, score] as const);

/** Plays the whole form and catches what `keep` says. */
const collect = (score: WrittenScore, keep: (index: number) => boolean) => {
  const course = createCourse(score, 8);
  const memory = createSongMemory(score);
  const taken: Taken[] = [];
  let count = 0;
  for (const phrase of course.phrases) {
    phrase.written?.notes.forEach((note, index) => {
      if (keep(count++) && phrase.written) {
        memory.caught(phrase.written, index);
        taken.push({ phrase: phrase.written, pass: phrase.index, index, beat: phrase.start + note.at });
      }
    });
    if (phrase.written) memory.passed(phrase.written);
  }
  return { taken, ending: memory.ending() };
};
const heads = (signs: ReturnType<typeof orbitOf>) => signs.reduce((sum, { steps }) => sum + steps.length, 0);

describe.each(cases)('the end of %s', (_name, score) => {
  it('meets the object on the last written note, with nothing in the way', () => {
    const course = createCourse(score, 8);
    course.extend(Number.POSITIVE_INFINITY);
    const { meet, seen, lights, theme } = stretchOf(course);
    expect(meet).toBe(course.notes[course.notes.length - 1].beat);
    expect(meet % 1).toBe(0);
    expect(seen).toBeLessThan(lights);
    expect(meet - lights).toBe(LAST_STRETCH);
    expect((theme - course.start) % score.meter).toBe(0);
    for (const hazard of course.hazards) expect(meet - hazard.beat).toBeGreaterThan(3);
  });

  it('sends every collected note up, in playing order', () => {
    const { taken, ending } = collect(score, () => true);
    const signs = orbitOf(taken, score, ending);
    expect(heads(signs)).toBe(taken.length);
    const beats = signs.flatMap((sign) => sign.beats);
    expect(beats).toEqual([...beats].sort((a, b) => a - b));
    for (const sign of signs) {
      expect(sign.symbol).not.toBe('s');
      if (sign.symbol !== 's') expect(sign.steps).toHaveLength(symbols[sign.symbol].heads.length);
    }
  });

  it('answers every note of the song that comes back, on its beat', () => {
    const { taken, ending } = collect(score, () => true);
    const sounding = new Set(orbitOf(taken, score, ending).flatMap(({ sounds }) => sounds));
    for (const note of ending) expect(sounding.has(note.beat)).toBe(true);
  });

  it('leaves out what was missed and never draws a broken beam', () => {
    const { taken, ending } = collect(score, (index) => index % 3 !== 0);
    const signs = orbitOf(taken, score, ending);
    expect(heads(signs)).toBe(taken.length);
    for (const sign of signs) {
      if (sign.symbol === 's') expect(sign.steps).toHaveLength(1);
      else expect(sign.steps).toHaveLength(symbols[sign.symbol].heads.length);
    }
    const sounding = new Set(signs.flatMap(({ sounds }) => sounds));
    for (const note of ending) expect(sounding.has(note.beat)).toBe(note.lead);
  });

  it('is quiet when nothing was collected', () => {
    const { taken, ending } = collect(score, () => false);
    expect(orbitOf(taken, score, ending)).toEqual([]);
  });
});

describe('the words of the end', () => {
  /** Seconds at which words and card come, for someone who taps at `taps`. */
  const watch = (taps: readonly number[], songEnds: number) => {
    let haste: Haste = 'none';
    let shown = 0;
    let line = 0;
    let touched = Number.NEGATIVE_INFINITY;
    for (let t = 0; t < 60; t += 1 / 60) {
      if (taps.some((tap) => tap >= t && tap < t + 1 / 60)) {
        haste = hasteAfterTap(haste, shown, t - touched);
        touched = t;
      }
      shown += paceOfEnding(haste, shown) / 60;
      if (!line && shown >= ENDING.line) line = t;
      if (cardIsDue(haste, shown, t >= songEnds)) return { line, card: t };
    }
    throw new Error('The card never came.');
  };
  const everyTime = (every: number) => Array.from({ length: 200 }, (_, i) => (i + 1) * every);

  it('the song is heard whole before the card', () => {
    expect(watch([], 21.4).card).toBeCloseTo(21.4, 1);
    // A lone tap, as anybody does who was still jumping, does not cut it either.
    for (const tap of [0.5, 2.1, 4, 7]) expect(watch([tap], 21.4).card).toBeCloseTo(21.4, 1);
  });

  it('a tap brings the words sooner and never takes away the time to read them', () => {
    expect(watch([2.1], 21.4).line).toBeLessThan(3.2);
    for (const taps of [[2.1], [2.1, 3.2], everyTime(0.25), everyTime(1)]) {
      const { line, card } = watch(taps, 0);
      expect(card - line).toBeGreaterThan(1.9);
    }
  });

  it('whoever has read them and taps goes on at once', () => {
    expect(watch([10], 21.4).card).toBeCloseTo(10, 1);
    // Also after drumming: a pause, and then a tap that is meant.
    expect(watch([...everyTime(0.25).filter((t) => t < 9), 10.5], 21.4).card).toBeCloseTo(10.5, 1);
  });

  it('whoever goes on drumming to the music hears it to its end', () => {
    for (const every of [0.15, 0.25, 0.6, 1.25]) {
      const { line, card } = watch(everyTime(every), 21.4);
      expect(card).toBeCloseTo(21.4, 1);
      expect(card - line).toBeGreaterThan(10);
    }
  });

  it('is over when the last bar of the theme is', () => {
    for (const score of runs) {
      const { theme, over } = stretchOf(createCourse(score, 8));
      const last = createSongMemory(score).ending().at(-1);
      expect(over - theme).toBe((last?.beat ?? 0) + (last?.beats ?? 0));
    }
  });
});
