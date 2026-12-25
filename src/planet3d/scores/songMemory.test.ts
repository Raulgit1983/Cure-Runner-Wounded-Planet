import { describe, expect, it } from 'vitest';
import type { WrittenPhrase } from '../contracts';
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
