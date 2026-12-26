import { describe, expect, it } from 'vitest';
import { bandpass } from './instruments/seeded';
import { FakeContext, FakeNode } from './fakeContext';
import { answerOf, CABIN, createSpace, DRIVE_ROOM, ECHO, HALL, NOOK, ROOM, WALLS, warmth, type Place } from './space';

const RATE = 44100;
const energy = (table: Float32Array, from = 0, to = table.length) => {
  let sum = 0;
  for (let i = Math.round(from); i < Math.min(table.length, to); i += 1) sum += table[i] * table[i];
  return sum;
};
const through = (table: Float32Array, hertz: number) => {
  const [first, second] = [bandpass(hertz, 1.4, RATE), bandpass(hertz, 1.4, RATE)];
  return table.map((value) => second(first(value)));
};
/** Seconds until 60 dB less, from the slope between -5 and -30 dB of what is still to come. */
const decay = (table: Float32Array) => {
  let left = energy(table);
  const all = left;
  let five = 0;
  for (let i = 0; i < table.length; i += 1) {
    left -= table[i] * table[i];
    if (!five && left < all * 10 ** -0.5) five = i;
    if (left < all * 10 ** -3) return ((i - five) / RATE) * (60 / 25);
  }
  return Number.POSITIVE_INFINITY;
};
const likeness = (a: Float32Array, b: Float32Array) => a.reduce((sum, value, i) => sum + value * b[i], 0) / Math.sqrt(energy(a) * energy(b));

const places: Array<[string, Place, number, number]> = [['room', ROOM, 0.4, 0.6], ['hall', HALL, 1.7, 2.3]];
describe.each(places)('the %s', (_name, place, least, most) => {
  const [left, right] = answerOf(place, RATE);

  it('lasts as long as it should, and its top dies before its middle', () => {
    for (const side of [left, right]) {
      const middle = decay(through(side, 700));
      expect(middle).toBeGreaterThan(least);
      expect(middle).toBeLessThan(most);
      expect(decay(through(side, 6000))).toBeLessThan(middle * 0.7);
    }
  });
  it('says nothing before its first wall, and its first walls are heard one by one', () => {
    const first = place.walls[0][0] * RATE;
    expect(energy(left, 0, first - 2)).toBeLessThan(energy(left) * 0.002);
    for (const [at] of place.walls) expect(at).toBeLessThan(0.06);
    expect(place.walls.length).toBeGreaterThanOrEqual(6);
  });
  it('is different left and right, and survives one single speaker', () => {
    expect(likeness(left, right)).toBeGreaterThan(0.1);
    expect(likeness(left, right)).toBeLessThan(0.75);
    const mono = left.map((value, i) => (value + right[i]) / 2);
    expect(10 * Math.log10(energy(mono) / ((energy(left) + energy(right)) / 2))).toBeGreaterThan(-3);
    expect(10 * Math.log10(energy(left) / energy(right))).toBeCloseTo(0, 0);
  });
  it('ends in silence, without a corner', () => {
    expect(Math.abs(left[left.length - 1])).toBeLessThan(1e-6);
    expect(energy(left, left.length - 0.05 * RATE)).toBeLessThan(energy(left) * 1e-5);
  });
  it('is the same place every time', () => {
    expect(answerOf(place, RATE)[1]).toEqual(right);
  });
});

describe('the cabin', () => {
  const [left, right] = answerOf(CABIN, RATE);
  /** One steep border, run backwards so that its own ringing does not make a tail longer. */
  const border = (kind: 'above' | 'below', hertz: number, q: number) => {
    const turn = (2 * Math.PI * hertz) / RATE;
    const [cos, wide] = [Math.cos(turn), Math.sin(turn) / (2 * q)];
    const sign = kind === 'below' ? 1 - cos : 1 + cos;
    const [b0, b1] = [sign / 2 / (1 + wide), (kind === 'below' ? sign : -sign) / (1 + wide)];
    const [a1, a2] = [(-2 * cos) / (1 + wide), (1 - wide) / (1 + wide)];
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    return (x: number) => {
      const y = b0 * (x + x2) + b1 * x1 - a1 * y1 - a2 * y2;
      [x2, x1, y2, y1] = [x1, x, y1, y];
      return y;
    };
  };
  const between = (table: Float32Array, low: number, high: number) => {
    const steps = [0.541, 1.307].flatMap((q) => [border('above', low, q), border('below', high, q)]);
    const out = new Float32Array(table.length + 8000);
    for (let i = out.length - 1; i >= 0; i -= 1) out[i] = steps.reduce((value, step) => step(value), table[i] ?? 0);
    return out;
  };
  /** Seconds to 60 dB less, from the slope between -5 and -25 dB. */
  const falls = (table: Float32Array) => {
    let left = energy(table);
    const all = left;
    let five = 0;
    for (let i = 0; i < table.length; i += 1) {
      left -= table[i] * table[i];
      if (!five && left < all * 10 ** -0.5) five = i;
      if (left < all * 10 ** -2.5) return ((i - five) / RATE) * 3;
    }
    return Number.POSITIVE_INFINITY;
  };

  it('dies away in 0.52, 0.83 and 0.43 s: low, middle and high', () => {
    for (const side of [left, right]) {
      const tail = side.subarray(Math.round(0.051 * RATE));
      for (const [low, high, wanted] of [[60, 250, 0.52], [250, 2000, 0.83], [2000, 8000, 0.43]]) {
        expect(Math.abs(falls(between(tail, low, high)) / wanted - 1)).toBeLessThan(0.12);
      }
    }
  });
  it('waits 18 ms, and has one wall on each side at 31 and 47', () => {
    expect(energy(left, 0, 0.0175 * RATE) + energy(right, 0, 0.0175 * RATE)).toBeLessThan(energy(left) * 1e-6);
    const louder = (at: number) => 10 * Math.log10(energy(left, at * RATE, (at + 0.003) * RATE) / energy(right, at * RATE, (at + 0.003) * RATE));
    expect(louder(0.031)).toBeGreaterThan(2.5);
    expect(louder(0.047)).toBeLessThan(-2.5);
    // It opens the picture and is still there in one single speaker.
    expect(likeness(left, right)).toBeLessThan(0.75);
    const mono = left.map((value, i) => (value + right[i]) / 2);
    expect(10 * Math.log10(energy(mono) / ((energy(left) + energy(right)) / 2))).toBeGreaterThan(-3);
  });
});

describe('two walls and nothing behind', () => {
  const sum = (table: Float32Array) => Math.sqrt(energy(table));
  const bare = answerOf(WALLS, RATE);
  it('is over before the ear can call it a room', () => {
    for (const side of bare) {
      expect(energy(side, 0, 0.029 * RATE)).toBeLessThan(energy(side) * 1e-4);
      expect(energy(side, 0.055 * RATE)).toBeLessThan(energy(side) * 0.001);
    }
  });
  it('makes a send of 0.1 a wall 20 dB under the voice', () => {
    // Where tunes are. A wall is dull above: that is what wood does.
    const click = new Float32Array(bare[0].length);
    click[Math.round(0.031 * RATE)] = 1;
    const [spoken, left, right] = [click, ...bare].map((table) => energy(through(table, 700), 0.029 * RATE, 0.045 * RATE));
    expect(10 * Math.log10((left + right) / 2 / spoken)).toBeGreaterThan(-3);
    expect(10 * Math.log10((left + right) / 2 / spoken)).toBeLessThan(1);
  });
  it('has a little air behind it in a nook, and the walls stay as loud', () => {
    const nook = answerOf(NOOK, RATE);
    nook.forEach((side, ear) => {
      const walls = sum(side.slice(Math.round(0.03 * RATE), Math.round(0.055 * RATE))) / sum(bare[ear]);
      expect(Math.abs(20 * Math.log10(walls))).toBeLessThan(2);
      const tail = energy(side, 0.06 * RATE) / energy(bare[ear]);
      expect(tail).toBeGreaterThan(0.15);
      expect(tail).toBeLessThan(0.7);
    });
  });
});

describe('what comes back', () => {
  const build = () => {
    const context = new FakeContext();
    return { context, space: createSpace(context.asContext, context.out) };
  };
  const made = (context: FakeContext, run: () => void) => {
    const before = context.nodes.length;
    run();
    return context.nodes.length - before;
  };

  it('builds only what is asked for, and each thing once', () => {
    const { context, space } = build();
    expect(context.nodes.filter(({ kind }) => kind === 'late')).toHaveLength(0);
    expect(made(context, () => space.room('cabin'))).toBeGreaterThan(0);
    expect(made(context, () => space.room('cabin'))).toBe(0);
    const near = space.echo(ECHO);
    expect(space.echo({ ...ECHO })).toBe(near);
    expect(space.echo({ beats: 1.5, again: 0.5, tone: 1500 })).not.toBe(near);
    space.dispose();
    expect(context.nodes.filter(({ connected }) => connected)).toHaveLength(0);
  });
  it('gives each tape its own part of the beat, also to one that comes later', () => {
    const { context, space } = build();
    const times = () => context.nodes.flatMap(({ delayTime }) => delayTime.moves.map(({ value }) => value));
    space.echo(ECHO);
    space.tempo(0, 0.5);
    space.echo({ beats: 1.5, again: 0.5, tone: 1500 });
    expect(times()).toEqual([0.375, 0.75]);
    // A stumble bends the tempo for a moment: no tape moves.
    space.tempo(1, 0.6);
    space.tempo(1.5, 0.5);
    expect(times()).toHaveLength(2);
  });
  it('steps 12 dB aside for a written silence', () => {
    const { context, space } = build();
    space.rest(2, 0.5);
    const [returns] = context.nodes.filter(({ gain }) => gain.moves.length);
    expect(returns).toBeInstanceOf(FakeNode);
    expect(20 * Math.log10(returns.gain.read(2.2))).toBeCloseTo(-12, 0);
    expect(returns.gain.read(1.99)).toBe(1);
    expect(returns.gain.read(3.2)).toBeGreaterThan(0.99);
  });
});

describe('the plain way out', () => {
  const nodes = (warm?: boolean) => {
    const context = new FakeContext();
    createSpace(context.asContext, context.out, () => undefined, warm);
    return context.nodes;
  };
  it('is a limiter that only wakes up near the top, and nothing that bends the wave', () => {
    const plain = nodes();
    const [limiter, ...others] = plain.filter(({ ratio }) => ratio.value > 1);
    expect(others).toHaveLength(0);
    expect(limiter.threshold.value).toBeGreaterThanOrEqual(-3);
    expect(plain.some((node) => 'curve' in node && node.curve)).toBe(false);
  });
  it('is warm only where a palette says so', () => {
    const warm = nodes(true);
    expect(warm.find(({ ratio }) => ratio.value > 1)?.threshold.value).toBeLessThan(-10);
    expect(warm.some((node) => 'curve' in node && node.curve)).toBe(true);
  });
});

describe('the warm way out', () => {
  it('leaves quiet sounds alone and never turns back', () => {
    expect(warmth(0)).toBe(0);
    expect(warmth(0.01) / 0.01).toBeCloseTo(1, 1);
    let last = Number.NEGATIVE_INFINITY;
    for (let x = -DRIVE_ROOM; x <= DRIVE_ROOM; x += 0.01) {
      expect(warmth(x)).toBeGreaterThan(last);
      last = warmth(x);
    }
    // At the ends of the curve it is flat: going past them cannot be heard as a corner.
    expect(warmth(DRIVE_ROOM) - warmth(DRIVE_ROOM - 0.01)).toBeLessThan(2e-4);
    expect(warmth(DRIVE_ROOM)).toBeLessThan(1.2);
  });
});
