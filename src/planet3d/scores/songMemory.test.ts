import { describe, expect, it } from 'vitest';
import type { ChapterId, WrittenPhrase } from '../contracts';
import { FIXED_STEP } from '../content/worldConfig';
import { createAutopilot } from '../game/autopilot';
import { phraseBeats } from '../game/notation';
import { createRunModel } from '../game/runModel';
import { fourSongs } from './fourSongs';
import { createSongMemory } from './songMemory';
import { songs } from './songs';

const score = songs['wounded-planet'];
const { A1, A2, a2 } = score.phrases;
const take = (memory: ReturnType<typeof createSongMemory>, phrase: WrittenPhrase, but = -1) => {
  phrase.notes.forEach((_, index) => index !== but && memory.caught(phrase, index));
  memory.passed(phrase);
};

describe('what stays in the song', () => {
  it('is a phrase caught whole, for good', () => {
    const memory = createSongMemory(score);
    take(memory, A1, 2);
    expect(memory.isKept('A1')).toBe(false);
    take(memory, A1);
    take(memory, A1, 0);
    expect(memory.isKept('A1')).toBe(true);
    expect(memory.keptCount).toBe(1);
  });

  it('never joins two halves of different passes', () => {
    const memory = createSongMemory(score);
    take(memory, A1, 0);
    memory.caught(A1, 0);
    expect(memory.isKept('A1')).toBe(false);
  });

  it('counts a variation for its original', () => {
    const memory = createSongMemory(score);
    take(memory, a2);
    expect(memory.isKept('A2')).toBe(true);
    const second = memory.ending().filter((note) => note.beat >= 8 && note.beat < 16);
    expect(second).toHaveLength(A2.notes.length);
    expect(second.every((note) => note.lead)).toBe(true);
  });

  it('answers with the latest whole phrase, once', () => {
    const memory = createSongMemory(score);
    take(memory, A1);
    take(memory, A2);
    expect(memory.takeAnswer()).toBe(A2);
    expect(memory.takeAnswer()).toBeNull();
  });

  it('always ends with the whole tune, even for someone who caught nothing', () => {
    const memory = createSongMemory(score);
    const total = score.theme.reduce((sum, id) => sum + score.phrases[id].notes.length, 0);
    expect(memory.ending()).toHaveLength(total);
    expect(memory.ending().some((note) => note.lead)).toBe(false);
    memory.caught(A1, 0);
    expect(memory.ending().filter((note) => note.lead)).toHaveLength(1);
  });
});

describe('a whole run', () => {
  const lights = Array.from({ length: 73 }, (_, i) => [Math.sin(i), Math.cos(i), 0] as const);
  /** Runs a song as the run mode does, and may let one phrase lose a head. */
  const run = (id: ChapterId, lost?: { entry: number; head: number }) => {
    const written = songs[id];
    const memory = createSongMemory(written);
    const model = createRunModel({ score: written, lights });
    const pilot = createAutopilot();
    const answers: Array<string | null> = [];
    model.begin();
    while (model.phase !== 'finale') {
      pilot.steer(model);
      for (const event of model.step(FIXED_STEP)) {
        if (event.type === 'collect') {
          const phrase = model.course.phrases[event.note.phrase].written;
          const skip = lost && event.note.phrase === lost.entry && event.note.index === lost.head;
          if (phrase && !skip) memory.caught(phrase, event.note.index);
        }
        if (event.type === 'phrase' && !event.phrase.written) answers.push(memory.takeAnswer()?.id ?? null);
        if (event.type === 'passed' && event.phrase.written) memory.passed(event.phrase.written);
      }
    }
    return { memory, answers };
  };

  it('keeps every phrase of someone who caught everything', () => {
    // Fails if the early touch of a first head is forgotten at the bar line.
    for (const id of ['wounded-planet', 'moonlight-mountain', 'black-forest'] as const) {
      const { memory, answers } = run(id);
      const slots = new Set(Object.values(songs[id].phrases).map((phrase) => phrase.slot));
      expect(memory.keptCount).toBe(slots.size);
      expect(answers).not.toContain(null);
      expect(memory.ending().every((note) => note.lead)).toBe(true);
    }
  });

  it('answers with the phrase before when the last one was not whole', () => {
    expect(run('wounded-planet').answers[0]).toBe('A4');
    expect(run('wounded-planet', { entry: 3, head: 0 }).answers[0]).toBe('A3');
  });
});

describe('the four songs', () => {
  const memory = createSongMemory(songs.chomper);
  const { M } = songs.chomper.phrases;

  it('follow each other without a gap and come home on the last redonda', () => {
    let at = 0;
    for (const part of fourSongs) {
      expect(part.from).toBe(at);
      at += phraseBeats(part.score);
    }
    expect(at).toBe(38);
    const notes = memory.ending();
    const last = notes[notes.length - 1];
    expect(last).toMatchObject({ midi: 60, beats: 4, beat: 34, lead: true });
    expect(notes.every((note, i) => i === 0 || note.beat >= notes[i - 1].beat + notes[i - 1].beats - 1e-9)).toBe(true);
  });

  it('sing the encounter with what came back in it', () => {
    M.notes.slice(0, 2).forEach((_, index) => memory.caught(M, index));
    expect(memory.hasHead(M, 1)).toBe(true);
    expect(memory.hasHead(M, 2)).toBe(false);
    const mine = memory.ending().filter((note) => note.beat >= 22 && note.beat < 30);
    expect(mine.map((note) => note.lead)).toEqual([true, true, false, false, false, false]);
  });
});
