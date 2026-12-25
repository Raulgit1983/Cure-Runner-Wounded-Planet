import { describe, expect, it } from 'vitest';
import { chords, finaleLine, melody, melodyNote, scoreAt } from './score';

const PENTATONIC = new Set([0, 2, 4, 7, 9]);
const fits = (midi: number) => PENTATONIC.has(midi % 12);

describe('the planet song', () => {
  it('stays inside C major pentatonic, tune and chords alike', () => {
    expect(melody.every(fits)).toBe(true);
    expect(finaleLine.every(([, midi]) => fits(midi))).toBe(true);
    for (const chord of chords) expect([chord.bass, ...chord.pad, ...chord.arp].every(fits)).toBe(true);
  });

  it('has a pitch for every note of a long run', () => {
    for (let index = 0; index < 400; index += 1) expect(melodyNote(index)).toBeGreaterThan(50);
  });

  it('gains layers as the light grows and never loses the heart', () => {
    const voices = (light: number) => {
      const found = new Set<string>();
      for (let step = 0; step < 64; step += 1) scoreAt(step, light).forEach((event) => found.add(event.voice));
      return found;
    };
    const sizes = [0, 0.15, 0.35, 0.5, 0.8].map((light) => voices(light).size);
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(sizes[0]).toBe(1);
    expect(sizes[4]).toBe(6);
    for (const light of [0, 0.5, 1]) expect(voices(light).has('heart')).toBe(true);
  });
});
