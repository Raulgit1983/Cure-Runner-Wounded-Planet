import { describe, expect, it } from 'vitest';
import { FakeContext } from '../fakeContext';
import { createInstrumentKit, midiToHz } from './kit';
import { celesta, peakOf, ringSeconds, strikeTable, vibraphone } from './mallets';
import { createGlass, glass } from './wm-extras';

const RATE = 44100;
const db = (value: number) => 20 * Math.log10(value);
/** Strength of one frequency from a moment on, for a while. */
const strength = (data: Float32Array, hz: number, from: number, seconds: number) => {
  const first = Math.round(from * RATE);
  const length = Math.round(seconds * RATE);
  let [re, im] = [0, 0];
  for (let i = 0; i < length; i += 1) {
    const value = (data[first + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / length));
    re += value * Math.cos((2 * Math.PI * hz * i) / RATE);
    im += value * Math.sin((2 * Math.PI * hz * i) / RATE);
  }
  return (4 * Math.hypot(re, im)) / length;
};

describe('the glass of the mountain', () => {
  it('has its overtone a little under two octaves, and well on its way out after a tenth of a second', () => {
    for (const midi of [65, 72, 79]) {
      const table = strikeTable(glass, midi, RATE);
      const pitch = midiToHz(midi);
      const at = (ratio: number, from: number) => strength(table, pitch * ratio, from, 0.03);
      expect(at(3.98, 0.002)).toBeGreaterThan(3 * at(3, 0.002));
      expect(db(at(3.98, 0.12) / at(3.98, 0.002))).toBeLessThan(-15);
      // Nothing under it but the note, which is not in this table.
      expect(db(at(2, 0.004) / at(3.98, 0.004))).toBeLessThan(-14);
    }
  });

  it('dies as glass does: an octave up, in half the time; metal hardly minds', () => {
    expect(ringSeconds(glass, 77) / ringSeconds(glass, 65)).toBeCloseTo(0.5, 6);
    for (const metal of [vibraphone, celesta]) expect(ringSeconds(metal, 77) / ringSeconds(metal, 65)).toBeGreaterThan(0.7);
  });

  it('has a stick that nobody hears, only the glass', () => {
    // Between the partials there is less than between those of a celesta, hammer and box included.
    const between = (bar: typeof glass) => {
      const table = strikeTable(bar, 72, RATE);
      const pitch = midiToHz(72);
      const noise = [1.4, 1.7, 2.2].map((ratio) => strength(table, pitch * ratio, 0, 0.02));
      return Math.max(...noise) / peakOf(bar, 72, table, RATE, 1);
    };
    expect(db(between(glass) / between(celesta))).toBeLessThan(-6);
  });

  it('is on the beat, damped at the written end, with two sources for a note', () => {
    const context = new FakeContext();
    const bar = createGlass(createInstrumentKit(context.asContext));
    bar.prepare?.([72]);
    const tables = context.buffers.length;
    bar(context.out, { at: 1, seconds: 0.5, midi: 72, level: 0.3 });
    expect(context.buffers).toHaveLength(tables);
    expect(context.sources).toHaveLength(2);
    for (const { startsAt, endsAt } of context.sources) {
      expect(startsAt).toBe(1);
      expect(endsAt).toBeLessThan(1.6);
    }
  });
});
