import { describe, expect, it } from 'vitest';
import { FakeContext, FakeNode, FakeParam } from '../fakeContext';
import { createInstrumentKit, midiToHz, type InstrumentKit, type Prepared } from './kit';
import {
  bellWith,
  celesta,
  createBell,
  createCelesta,
  createGlockenspiel,
  createKalimba,
  createMarimba,
  createMusicBox,
  createVibraphone,
  glockenspiel,
  kalimba,
  marimba,
  musicBox,
  peakOf,
  ringSeconds,
  ringTable,
  strikeTable,
  vibraphone
} from './mallets';

const RATE = 44100;
const bars = { kalimba, marimba, vibraphone, musicBox, celesta, glockenspiel, bell: bellWith() };

/** Strength of one frequency from a moment on, for a while. */
const strength = (data: Float32Array, hz: number, from: number, seconds: number, rate = RATE) => {
  const first = Math.round(from * rate);
  const length = Math.round(seconds * rate);
  let [re, im] = [0, 0];
  for (let i = 0; i < length; i += 1) {
    const value = (data[first + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / length));
    re += value * Math.cos((2 * Math.PI * hz * i) / rate);
    im += value * Math.sin((2 * Math.PI * hz * i) / rate);
  }
  return (4 * Math.hypot(re, im)) / length;
};
/** The strongest frequency close to where it is expected. */
const found = (data: Float32Array, near: number, from: number, seconds: number) => {
  let [best, size] = [0, 0];
  for (let hz = near * 0.95; hz <= near * 1.05; hz += near / 1000) {
    const now = strength(data, hz, from, seconds);
    if (now > size) [best, size] = [hz, now];
  }
  return best;
};
const decibels = (a: number, b: number) => 20 * Math.log10(a / b);

describe('the tables', () => {
  it.each(Object.entries(bars))('%s: starts and ends in silence and never leaves the scale', (_name, bar) => {
    for (const midi of [bar.range[0], bar.centre, bar.range[1]]) {
      const table = strikeTable(bar, midi, RATE);
      const top = table.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
      expect(top).toBeGreaterThan(0.05);
      expect(top).toBeLessThan(2.5);
      expect(table[0]).toBe(0);
      expect(Math.abs(table[table.length - 1])).toBeLessThan(1e-4);
      // Once the hands of both tables meet, the note is exactly as loud as asked.
      for (const share of bar.touch) {
        const peak = peakOf(bar, midi, table, RATE, share);
        expect(peak).toBeGreaterThan(0.45);
        expect(peak).toBeLessThan(2.6);
      }
      expect(table.length / RATE).toBeLessThanOrEqual(bar.table + 0.001);
    }
  });

  it.each([
    ['kalimba', kalimba, 48, [5.4]],
    ['marimba', marimba, 60, [4, 9.7]],
    ['vibraphone', vibraphone, 60, [4, 10]],
    ['music box', musicBox, 72, [6.27, 17.55]],
    ['celesta', celesta, 72, [2.76, 5.4]],
    ['glockenspiel', glockenspiel, 79, [2.76, 5.4, 8.93]],
    ['bell', bellWith(), 60, [1, 1.2, 2, 2.67, 3, 4]],
    ['major bell', bellWith(1.25), 60, [1.25]]
  ] as const)('%s: its partials are where the metal or the wood puts them', (_name, bar, midi, ratios) => {
    const table = strikeTable(bar, midi, RATE);
    const pitch = midiToHz(midi);
    const long = ratios[0] < 2 ? 0.4 : 0.06;
    for (const ratio of ratios) expect(found(table, pitch * ratio, 0.002, long) / pitch / ratio).toBeCloseTo(1, 1.8);
  });

  it('the second partial of the marimba dies five times faster than its note', () => {
    const table = strikeTable(marimba, 60, RATE);
    const pitch = midiToHz(60) * 4;
    const lost = decibels(strength(table, pitch, 0.02, 0.04), strength(table, pitch, 0.08, 0.04));
    expect(ringSeconds(marimba, 60) / ((60 * 0.06) / lost)).toBeCloseTo(5, 0);
  });

  it('the ring closes on itself without a step', () => {
    for (const bar of Object.values(bars)) {
      const table = ringTable(bar, 22050);
      expect(table[0]).toBeCloseTo(0, 6);
      const seam = Math.abs(table[0] - table[table.length - 1]);
      expect(seam).toBeLessThanOrEqual(Math.abs(table[1] - table[0]) * 1.1);
    }
  });

  it('low bars ring longer than high ones, wood shorter than metal', () => {
    for (const bar of Object.values(bars)) expect(ringSeconds(bar, bar.range[0])).toBeGreaterThan(ringSeconds(bar, bar.range[1]));
    expect(ringSeconds(vibraphone, 72)).toBeGreaterThan(5);
    expect(ringSeconds(marimba, 48)).toBeGreaterThan(1.5);
    expect(ringSeconds(marimba, 84)).toBeLessThan(0.5);
    expect(ringSeconds(musicBox, 72)).toBeLessThan(1);
  });

  it('is the same every time', () => {
    expect(strikeTable(kalimba, 60, RATE)).toEqual(strikeTable(kalimba, 60, RATE));
  });
});

/** Paper for tables: the shared one only knows oscillators. */
class TablePaper extends FakeContext {
  sampleRate = RATE;
  readonly sources: Array<FakeNode & { playbackRate: FakeParam; loop?: boolean }> = [];
  buffers = 0;
  createBuffer = (_channels: number, length: number, sampleRate: number) => {
    this.buffers += 1;
    const data = new Float32Array(length);
    return { length, sampleRate, duration: length / sampleRate, getChannelData: () => data };
  };
  createBufferSource = () => {
    const node = Object.assign(this.createGain(), { playbackRate: new FakeParam() });
    this.sources.push(node);
    return node;
  };
}
const paper = (make: (kit: InstrumentKit) => Prepared) => {
  const context = new TablePaper();
  const bar = make(createInstrumentKit(context.asContext));
  return { context, bar };
};

describe('the instruments', () => {
  it.each([
    ['kalimba', createKalimba, 4],
    ['marimba', createMarimba, 4],
    ['vibraphone', createVibraphone, 4],
    ['vibraphone with its motor', (kit: InstrumentKit) => createVibraphone(kit, { hz: 4.8, depth: 0.3 }), 7],
    ['music box', createMusicBox, 4],
    ['celesta', createCelesta, 4],
    ['glockenspiel', createGlockenspiel, 4],
    ['bell', createBell, 5]
  ] as const)('%s: on the beat, gone soon after its value, few nodes', (_name, make, nodes) => {
    const { context, bar } = paper(make);
    bar.prepare?.([72]);
    const { buffers } = context;
    bar(context.out, { at: 1, seconds: 0.5, midi: 72, level: 0.3 });
    expect(context.buffers).toBe(buffers);
    expect(context.nodes).toHaveLength(nodes);
    for (const source of [...context.sources, ...context.oscillators]) {
      expect(source.startsAt).toBe(1);
      expect(source.endsAt).toBeLessThan(1.6);
      source.onended?.();
    }
    expect(context.nodes.filter((node) => node.connected)).toHaveLength(0);
    const [ring] = context.sources.filter((source) => source.loop);
    const envelope = (ring.to[0] as FakeNode).gain;
    expect(envelope.read(1)).toBe(0);
    // Still ringing until 45 ms before the end, and 30 dB lower when it ends.
    expect(envelope.read(1.5)).toBeLessThan(envelope.read(1.454) * 0.035);
  });

  it('asks more of the strike when the touch is harder, at the same peak', () => {
    const { context, bar } = paper(createMarimba);
    bar(context.out, { at: 1, seconds: 1, midi: 60, level: 0.3, accent: 0 });
    bar(context.out, { at: 3, seconds: 1, midi: 60, level: 0.3, accent: 1 });
    const [soft, softRing, hard, hardRing] = context.sources.map((source) => (source.to[0] as FakeNode).gain.read(source.startsAt + 0.007));
    expect(hard / hardRing).toBeGreaterThan((soft / softRing) * 2);
  });

  it('plays a late note whole enough and ends it where it was written', () => {
    const { context, bar } = paper(createKalimba);
    context.currentTime = 2;
    bar(context.out, { at: 1.95, seconds: 0.5, midi: 60, level: 0.3 });
    expect(context.sources[0].startsAt).toBeCloseTo(2.002);
    expect(context.sources[1].endsAt).toBeGreaterThan(2.45);
    expect(context.sources[1].endsAt).toBeLessThan(2.53);
  });
});
