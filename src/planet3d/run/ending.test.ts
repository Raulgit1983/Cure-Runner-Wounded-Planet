import { describe, expect, it } from 'vitest';
import type { WrittenScore } from '../contracts';
import { createCourse } from '../game/course';
import { symbols } from '../game/notation';
import { createSongMemory } from '../scores/songMemory';
import { songs } from '../scores/songs';
import { LAST_STRETCH, orbitOf, stretchOf, type Taken } from './ending';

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
