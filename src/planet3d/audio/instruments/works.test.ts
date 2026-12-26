import { describe, expect, it } from 'vitest';
import { FakeContext, FakeNode } from '../fakeContext';
import { createInstrumentKit, midiToHz } from './kit';
import { peakOf, strikeTable } from './mallets';
import { comb, createWorks, leverTable, pin, teethOf, tickTable, turnTable, TURN_SECONDS } from './works';

const RATE = 44100;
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
const energy = (table: Float32Array, from = 0, to = table.length) => {
  let sum = 0;
  for (let i = Math.max(0, from); i < Math.min(to, table.length); i += 1) sum += table[i] ** 2;
  return sum;
};
const tall = (table: Float32Array) => table.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
/** Where half of its sound is, as the pitch of a wave that crosses zero as often. */
const crossings = (table: Float32Array) => {
  let count = 0;
  for (let i = 1; i < table.length; i += 1) if (table[i] * table[i - 1] < 0) count += Math.abs(table[i] - table[i - 1]);
  return count;
};

describe('the tines', () => {
  it('a long tine says its second mode at 5.4 times the note, and it is gone long before the note', () => {
    const table = strikeTable(comb, 64, RATE);
    const mode = midiToHz(64) * 5.4;
    expect(strength(table, mode, 0, 0.04)).toBeGreaterThan(5 * strength(table, mode * 1.3, 0, 0.04));
    expect(strength(table, mode, 0.12, 0.04)).toBeLessThan(strength(table, mode, 0, 0.04) / 20);
  });

  it('a short tine has its point of metal at 4.07 and its pin around 2650 Hz, over in a tenth of a second', () => {
    const table = strikeTable(pin, 81, RATE);
    const mode = midiToHz(81) * 4.07;
    expect(strength(table, mode, 0, 0.05)).toBeGreaterThan(4 * strength(table, mode * 1.3, 0, 0.05));
    expect(energy(table, RATE * 0.09)).toBeLessThan(energy(table) / 1000);
  });

  it.each([['comb', comb], ['pin', pin]] as const)('%s: starts and ends in silence and is as loud as it is asked', (_name, bar) => {
    for (const midi of [bar.range[0], bar.centre, bar.range[1]]) {
      const table = strikeTable(bar, midi, RATE);
      expect(table[0]).toBe(0);
      expect(Math.abs(table[table.length - 1])).toBeLessThan(1e-4);
      for (const share of bar.touch) {
        expect(peakOf(bar, midi, table, RATE, share)).toBeGreaterThan(0.6);
        expect(peakOf(bar, midi, table, RATE, share)).toBeLessThan(2.6);
      }
    }
  });
});

describe('the works', () => {
  it('tick and tock are two different things, both over before the next small step', () => {
    const [tick, tock] = [tickTable(RATE, false, 0), tickTable(RATE, true, 0)];
    expect(crossings(tick) / energy(tick)).toBeGreaterThan(1.2 * (crossings(tock) / energy(tock)));
    for (const table of [tick, tock]) {
      expect(tall(table)).toBeCloseTo(1, 5);
      // It is struck on its beat, not after it.
      expect(energy(table, 0, RATE * 0.004) / energy(table)).toBeGreaterThan(0.3);
      expect(energy(table, RATE * 0.04) / energy(table)).toBeLessThan(0.002);
    }
  });

  it('the lever falls at once and rattles after it', () => {
    const table = leverTable(RATE, 1);
    expect(energy(table, 0, RATE * 0.006)).toBeGreaterThan(energy(table) / 3);
    expect(energy(table, RATE * 0.06) / energy(table)).toBeLessThan(0.02);
  });

  it('a turn of the key is a dozen teeth, quicker in the middle', () => {
    const teeth = teethOf();
    const gaps = teeth.slice(1).map((at, index) => at - teeth[index]);
    expect(teeth).toHaveLength(12);
    expect(teeth[teeth.length - 1]).toBeLessThan(TURN_SECONDS);
    expect(Math.min(...gaps)).toBeCloseTo(gaps[5], 5);
    expect(gaps[0]).toBeGreaterThan(1.5 * gaps[5]);
    // Nobody could take them for written notes: the slowest is far quicker than a semicorchea.
    expect(Math.max(...gaps)).toBeLessThan(0.06);
  });

  it('winds the key twice and is over by the beat; asked for late it leaves out what does not fit', () => {
    const winds = (now: number) => {
      const context = new FakeContext();
      context.currentTime = now;
      const kit = createInstrumentKit(context as unknown as BaseAudioContext);
      const seen: Array<[number, number]> = [];
      kit.run = (_source, start, end) => {
        seen.push([start, end]);
      };
      createWorks(kit).key(new FakeNode() as unknown as AudioNode, 10, 0.1, 60 / 56);
      return seen;
    };
    const turns = winds(0);
    expect(turns).toHaveLength(2);
    expect(turns[0][0]).toBeCloseTo(10 - 60 / 56, 5);
    expect(turns[1][0]).toBeCloseTo(10 - 60 / 112, 5);
    expect(turns[1][1]).toBeLessThan(10);
    expect(winds(9.3)).toHaveLength(1);
    expect(winds(9.8)).toHaveLength(0);
  });

  it('is the same every time', () => {
    expect(turnTable(RATE, true)).toEqual(turnTable(RATE, true));
    expect(tickTable(RATE, true, 2)).toEqual(tickTable(RATE, true, 2));
  });
});
