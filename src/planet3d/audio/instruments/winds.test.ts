import { describe, expect, it } from 'vitest';
import type { InstrumentKit } from './kit';
import {
  BASS_CLARINET, CLARINET, createClarinet, createReedOrgan, edgeOf, FLUTE, partialsOf, pressureOf, releaseOf, REEDS, shapeOf,
  softBrass, turnOf, type Wind
} from './winds';

const db = (value: number) => 20 * Math.log10(value);
/** Decibels under the note itself, as blown at that level; [0] is the note. */
const heard = (wind: Wind, midi: number, level: number) => {
  const soft = partialsOf(wind, midi, 'soft');
  const loud = partialsOf(wind, midi, 'loud');
  const edge = edgeOf(pressureOf({ level }));
  return Array.from(soft, (value, index) => db(value + edge * (loud[index] - value)));
};
const winds = { clarinet: CLARINET, bass: BASS_CLARINET, flute: FLUTE, brass: softBrass(0.4) };
const most = (list: Float32Array) => list.reduce((top, value) => Math.max(top, Math.abs(value)), 0);

describe('the colour of the winds', () => {
  it('leaves out the even partials of a low clarinet and lets them in above the break', () => {
    for (const midi of [52, 57, 60, 64]) {
      const [, second, third, , fifth, , seventh] = heard(CLARINET, midi, 0.3);
      expect(second).toBeLessThan(third - 20);
      expect(third).toBeGreaterThan(-9);
      expect(third).toBeLessThan(-2.5);
      expect(fifth).toBeGreaterThan(-14.5);
      expect(fifth).toBeLessThan(-7);
      expect(seventh).toBeLessThan(fifth);
    }
    expect(heard(CLARINET, 79, 0.3)[1]).toBeGreaterThan(-15);
  });

  it('is brighter when louder, all of them', () => {
    for (const wind of Object.values(winds)) {
      const soft = heard(wind, 62, 0.05);
      const loud = heard(wind, 62, 0.4);
      for (const index of [2, 4, 6]) expect(loud[index]).toBeGreaterThan(soft[index] + 4);
    }
  });

  it('gives the bass clarinet what a phone can say, and the flute almost nothing but the note', () => {
    const bass = heard(BASS_CLARINET, 38, 0.3);
    for (const index of [2, 4, 6]) expect(bass[index]).toBeGreaterThan(-12);
    const flute = heard(FLUTE, 72, 0.3);
    expect(Math.abs(flute[1] + 10)).toBeLessThan(2);
    expect(flute[2]).toBeLessThan(-17);
  });

  it('turns partials into one round of a wave that begins at rest', () => {
    const turn = turnOf(Float32Array.from([1, 0, 0.5]));
    expect(turn[0]).toBeCloseTo(0, 6);
    const strength = (k: number) =>
      2 * Math.hypot(
        turn.reduce((sum, v, i) => sum + v * Math.sin((2 * Math.PI * k * i) / turn.length), 0),
        turn.reduce((sum, v, i) => sum + v * Math.cos((2 * Math.PI * k * i) / turn.length), 0)
      ) / turn.length;
    expect([1, 2, 3, 4].map((k) => Number(strength(k).toFixed(4)))).toEqual([1, 0, 0.5, 0]);
  });
});

describe('a note as a gesture', () => {
  const body = { rest: 0.245, settle: 0.049 };
  const db = (value: number) => 20 * Math.log10(value);
  it('withdraws to its plateau at once, stays there to the written end and darkens on the way', () => {
    for (const wind of [CLARINET, BASS_CLARINET, FLUTE]) {
      const { tone, edge, step } = shapeOf(wind, 1, 2.1, 0.7, false, body);
      const at = (curve: Float32Array, time: number) => curve[Math.round(time / step)];
      const top = tone.reduce((most, value) => Math.max(most, value), 0);
      expect(db(at(tone, 0.4) / top)).toBeLessThan(-9);
      expect(db(at(tone, 0.4) / top)).toBeGreaterThan(-13);
      // A blanca is still there to be counted when it ends.
      expect(at(tone, 2)).toBeGreaterThan(at(tone, 0.4) * 0.85);
      // Less edge in what stays than in what spoke: darker, not only softer.
      expect(at(edge, 0.4) / at(tone, 0.4)).toBeLessThan((0.5 * at(edge, 0.03)) / at(tone, 0.03));
    }
  });
  it('can be slow to arrive, and does not tremble until it is told to', () => {
    const slow = shapeOf(CLARINET, 1, 2.1, 0.7, false, { rest: 0.7, settle: 0.2, attack: 0.042 });
    const quick = shapeOf(CLARINET, 1, 2.1, 0.7, false, { rest: 0.7, settle: 0.2, attack: 0.018 });
    const reaches = ({ tone, step }: typeof slow) => {
      const top = tone.reduce((most, value) => Math.max(most, value), 0);
      return tone.findIndex((value) => value > top * 0.9) * step;
    };
    expect(reaches(slow)).toBeGreaterThan(reaches(quick) + 0.01);
    const still = shapeOf(CLARINET, 1, 2.1, 0.7, false, { ...body, trembles: Number.POSITIVE_INFINITY });
    const shakes = shapeOf(CLARINET, 1, 2.1, 0.7, false, { ...body, trembles: 0.41 });
    const spread = (curve: Float32Array, from: number, to: number) => {
      const part = Array.from(curve).slice(Math.round(from / slow.step), Math.round(to / slow.step));
      return Math.max(...part) - Math.min(...part);
    };
    expect(spread(shakes.bend, 0.2, 0.38)).toBeCloseTo(spread(still.bend, 0.2, 0.38), 6);
    expect(spread(shakes.bend, 1, 1.9)).toBeGreaterThan(spread(still.bend, 1, 1.9));
  });
});

describe('how a note is blown', () => {
  it('is on the beat, lasts its value and is gone when it ends', () => {
    for (const wind of Object.values(winds)) {
      for (const seconds of [0.13, 0.27, 0.54, 2.1]) {
        const { tone, edge, glint, breath, step } = shapeOf(wind, 3.2, seconds, 0.7, false);
        const at = (time: number) => tone[Math.round(time / step)];
        expect(at(0.025)).toBeGreaterThan(0.7 * Math.min(1, at(0.06)));
        expect(tone[0]).toBe(0);
        for (const curve of [tone, edge, glint, breath]) expect(curve[curve.length - 1]).toBeCloseTo(0, 6);
        expect((tone.length - 1) * step).toBeCloseTo(seconds, 6);
        expect(releaseOf(seconds)).toBeLessThanOrEqual(Math.min(0.05, seconds * 0.12));
        expect(at(seconds - releaseOf(seconds) - step)).toBeGreaterThan(0.7);
        expect(most(tone)).toBeLessThan(1.15);
      }
    }
  });

  it('begins a little under the note, settles, and only shakes when it is long', () => {
    const cents = (list: Float32Array) => Array.from(list, (value) => 1200 * Math.log2(value));
    const long = shapeOf(CLARINET, 1, 2, 0.7, false);
    const bend = cents(long.bend);
    expect(bend[0]).toBeGreaterThan(-13);
    expect(bend[0]).toBeLessThan(-5);
    for (const value of bend.slice(Math.round(0.06 / long.step))) expect(Math.abs(value)).toBeLessThan(6.5);
    const wide = (seconds: number) => {
      const { bend: bends, step } = shapeOf(FLUTE, 1, seconds, 0.7, false);
      const held = cents(bends).slice(Math.round(0.1 / step));
      return Math.max(...held) - Math.min(...held);
    };
    expect(wide(0.5)).toBeLessThan(9);
    expect(wide(2)).toBeGreaterThan(18);
  });

  it('is one player: a softer tongue in a line, and a drift that runs on', () => {
    const first = shapeOf(CLARINET, 5, 0.5, 0.7, false);
    const next = shapeOf(CLARINET, 5.5, 0.5, 0.7, true);
    const again = shapeOf(CLARINET, 5.5, 0.5, 0.7, false);
    expect(next.breath[1]).toBeLessThan(again.breath[1] * 0.75);
    expect(next.bend[0]).toBeGreaterThan(again.bend[0]);
    expect(1200 * Math.log2(first.bend[first.bend.length - 1])).toBeCloseTo(1200 * Math.log2(again.bend[0]) + CLARINET.scoop, 1);
  });
});

/** A kit of paper: counts nodes and writes down what is started. */
const paperKit = () => {
  let nodes = 0;
  const runs: Array<{ start: number; end: number }> = [];
  const curves: Array<{ values: Float32Array; at: number; seconds: number }> = [];
  const param = () => ({
    value: 0,
    setValueCurveAtTime: (values: Float32Array, at: number, seconds: number) => curves.push({ values, at, seconds })
  });
  const node = () => {
    nodes += 1;
    const self = { gain: param(), frequency: param(), Q: param(), playbackRate: param(), connect: (to: unknown) => to };
    return self;
  };
  const context = {
    currentTime: 0, sampleRate: 44100, createGain: node, createBufferSource: node, createBiquadFilter: node,
    createBuffer: (_: number, length: number) => {
      const samples = new Float32Array(length);
      return { getChannelData: () => samples };
    }
  };
  const kit = {
    context, noise: {}, soon: (at: number) => Math.max(context.currentTime + 0.002, at),
    run: (_: unknown, start: number, end: number) => void runs.push({ start, end })
  } as unknown as InstrumentKit;
  return { kit, runs, curves, count: () => nodes };
};

describe('what a note costs', () => {
  it('starts on its beat, with four sources and no more than ten nodes', () => {
    const { kit, runs, curves, count } = paperKit();
    createClarinet(kit)({} as AudioNode, { at: 1, seconds: 0.5, midi: 64, level: 0.3 });
    expect(runs).toHaveLength(4);
    expect(count()).toBeLessThanOrEqual(10);
    expect(Math.max(...runs.map(({ end }) => end))).toBeLessThan(1.51);
    expect(Math.min(...runs.map(({ start }) => start))).toBeGreaterThan(0.99);
    for (const { at, seconds, values } of curves) {
      expect(at + seconds).toBeCloseTo(1.5, 6);
      expect(values.every(Number.isFinite)).toBe(true);
    }
  });

  it('still ends with its value when it is asked for late', () => {
    const { kit, runs } = paperKit();
    createClarinet(kit)({} as AudioNode, { at: -0.1, seconds: 0.5, midi: 64, level: 0.3 });
    expect(Math.max(...runs.map(({ end }) => end))).toBeLessThan(0.41);
  });

  it('holds a voice of a chord with two reeds, never above its level', () => {
    const { kit, runs, count } = paperKit();
    createReedOrgan(kit)({} as AudioNode, { at: 0.1, seconds: 2, midi: 60, level: 0.1 });
    expect(runs).toHaveLength(2);
    expect(count()).toBe(4);
    expect(db(partialsOf(REEDS[0], 60, 'loud')[6])).toBeLessThan(-15);
  });
});
