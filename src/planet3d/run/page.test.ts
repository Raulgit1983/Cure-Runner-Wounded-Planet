import { describe, expect, it } from 'vitest';
import type { Direction, WrittenPhrase } from '../contracts';
import { FIXED_STEP } from '../content/worldConfig';
import { createAutopilot } from '../game/autopilot';
import { phraseBeats, soundingOf } from '../game/notation';
import { createRunModel } from '../game/runModel';
import { createSongMemory } from '../scores/songMemory';
import { songs } from '../scores/songs';
import { createPages } from './page';

const runs = [songs['wounded-planet'], songs['moonlight-mountain'], songs['black-forest']];
const lights = Array.from({ length: 40 }, (_, i): Direction => [Math.sin(i), Math.cos(i), 0]);

interface Turn {
  entry: number;
  bar: 0 | 1;
  /** Beats between the page and the first sign on it. */
  ahead: number;
  phrase: WrittenPhrase | null;
}

/** Plays a song as the run does it and notes down every page. */
const read = (score: (typeof runs)[number], plays: boolean) => {
  const model = createRunModel({ lights, score });
  const memory = createSongMemory(score);
  const pilot = createAutopilot();
  model.begin();
  const pages = createPages(model.course, memory);
  const turns: Turn[] = [];
  const inked = new Map<string, number>();
  const toSound: Array<{ entry: number; index: number; beat: number }> = [];
  const sung: number[] = [];
  let last = '0 0';
  let heard = -1;
  while (model.phase === 'running') {
    if (plays) pilot.steer(model);
    for (const event of model.step(FIXED_STEP)) {
      if (event.type === 'collect') {
        const { note } = event;
        memory.caught(score.phrases[score.form[note.phrase]], note.index);
        toSound.push({ entry: note.phrase, index: note.index, beat: soundingOf(note, event.touch).beat });
      }
      if (event.type === 'passed' && event.phrase.written) memory.passed(event.phrase.written);
      // The music asks at the start of the entry, as it does in the game.
      if (event.type === 'phrase' && !event.phrase.written) pages.answerOf(event.phrase.index);
    }
    while (toSound.length && toSound[0].beat <= model.beats) {
      const { entry, index } = toSound[0];
      toSound.shift();
      if (pages.ink(entry, index, model.beats)) inked.set(`${entry} ${index}`, model.beats);
    }
    pages.step(model.beats);
    if (pages.sounding !== heard) {
      heard = pages.sounding;
      if (heard >= 0) sung.push(model.beats - model.course.phrases[pages.entry].start);
    }
    const now = `${pages.entry} ${pages.bar}`;
    if (now === last) continue;
    last = now;
    const { start } = model.course.phrases[pages.entry];
    turns.push({ entry: pages.entry, bar: pages.bar, phrase: pages.phrase, ahead: start + pages.bar * score.meter - model.beats });
  }
  return { turns, inked, sung, course: model.course };
};

describe.each(runs.map((score) => [score.chapter, score] as const))('the paper of %s', (_name, score) => {
  it('shows every bar once, in order, always before it starts', () => {
    for (const plays of [true, false]) {
      const { turns } = read(score, plays);
      const expected = score.form.flatMap((_, entry) => [`${entry} 0`, `${entry} 1`]).slice(1);
      expect(turns.map(({ entry, bar }) => `${entry} ${bar}`)).toEqual(expected);
      for (const { ahead } of turns) expect(ahead).toBeGreaterThan(0.2);
    }
  });

  it('gives time to read wherever the bar before leaves some', () => {
    const { turns } = read(score, true);
    for (const { entry, bar, ahead } of turns) {
      const before = score.phrases[score.form[bar ? entry : entry - 1]];
      // Around an answer the page follows the song; a bar that is full to its end leaves no room.
      if (!before || score.form[entry] === 'R') continue;
      const from = bar ? 0 : score.meter;
      const signs = [...before.notes.map(({ at }) => at), ...before.rests].filter((at) => at >= from && at < from + score.meter);
      const free = from + score.meter - Math.max(...signs);
      expect(ahead).toBeGreaterThan(Math.min(3.6, free - 0.4));
    }
  });

  it('never turns the page before its last head was gold', () => {
    const { inked } = read(score, true);
    const heads = score.form.reduce((sum, id) => sum + (id === 'R' ? 0 : score.phrases[id].notes.length), 0);
    expect(inked.size).toBe(heads);
  });

  it('writes the phrase the world sings back, and follows it head by head', () => {
    const { turns, sung } = read(score, true);
    const answers = turns.filter(({ entry, bar }) => score.form[entry] === 'R' && bar === 0);
    expect(answers.length).toBeGreaterThan(2);
    const starts: number[] = [];
    for (const { entry, phrase, ahead } of answers) {
      // Everything was caught, so it is the phrase right before.
      expect(phrase).toBe(score.phrases[score.form[entry - 1]]);
      expect(ahead).toBeLessThanOrEqual(2);
      starts.push(...(phrase?.notes.map(({ at }) => at) ?? []));
    }
    expect(sung).toHaveLength(starts.length);
    sung.forEach((at, i) => expect(at - starts[i]).toBeLessThan(0.05));
    for (const at of sung) expect(at).toBeLessThan(phraseBeats(score));
  });
});

describe('the paper of an answer', () => {
  it('is the same phrase whether the music asks before the entry or inside it', () => {
    const score = songs['wounded-planet'];
    const model = createRunModel({ lights, score });
    model.begin();
    const kept = [score.phrases[score.form[0]], null, null];
    const pages = createPages(model.course, { takeAnswer: () => kept.shift() ?? null });
    const entry = score.form.indexOf('R');
    // Half a beat ahead the entry being run is still the one before.
    const early = pages.nextAnswer(entry - 1);
    expect(early).toBe(score.phrases[score.form[0]]);
    expect(pages.nextAnswer(entry)).toBe(early);
    pages.step(model.course.phrases[entry].start);
    expect(pages.entry).toBe(entry);
    expect(pages.phrase).toBe(early);
    // The next answer is another one.
    expect(pages.nextAnswer(entry + 1)).toBeNull();
  });

  it('stays empty when no phrase was caught whole', () => {
    const score = songs['wounded-planet'];
    const model = createRunModel({ lights, score });
    model.begin();
    const pages = createPages(model.course, { takeAnswer: () => null });
    pages.step(model.course.start + score.form.indexOf('R') * phraseBeats(score) + 1);
    expect(score.form[pages.entry]).toBe('R');
    expect(pages.phrase).toBeNull();
    expect(pages.sounding).toBe(-1);
  });
});
