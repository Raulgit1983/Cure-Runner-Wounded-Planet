import { describe, expect, it } from 'vitest';
import { paletteOf, planets } from '../palettes';
import type { InstrumentKit } from './kit';
import {
  brushTable,
  createPercussion,
  heartShare,
  heartTable,
  KNOCK_HERTZ,
  knockTable,
  shakerTable,
  shieldTable,
  SKIN_HERTZ,
  cryTable,
  splashTable,
  swellTable
} from './percussion';
import { alike, seeded } from './seeded';

const RATE = 44100;

/** Strength of one frequency in a table. */
const at = (table: Float32Array, hertz: number, from = 0, to = table.length) => {
  let x = 0;
  let y = 0;
  // A hand that turns: far cheaper than a sine for every sample.
  const turnX = Math.cos((2 * Math.PI * hertz) / RATE);
  const turnY = Math.sin((2 * Math.PI * hertz) / RATE);
  let handX = 1;
  let handY = 0;
  for (let i = from; i < to; i += 1) {
    x += table[i] * handX;
    y += table[i] * handY;
    const next = handX * turnX - handY * turnY;
    handY = handX * turnY + handY * turnX;
    handX = next;
  }
  return Math.hypot(x, y);
};
/** Share of the energy between two frequencies, by a coarse walk over the spectrum. */
const share = (table: Float32Array, low: number, high: number) => {
  let inside = 0;
  let all = 0;
  const step = 1 / (table.length / RATE);
  for (let hertz = step; hertz < 16000; hertz += Math.max(step, 20)) {
    const power = at(table, hertz) ** 2;
    all += power;
    if (hertz >= low && hertz < high) inside += power;
  }
  return inside / all;
};
const energy = (table: Float32Array) => table.reduce((sum, value) => sum + value * value, 0);
const loudestAt = (table: Float32Array) => table.reduce((best, value, i) => (Math.abs(value) > Math.abs(table[best]) ? i : best), 0) / RATE;

const cries = Object.entries({
  ...planets, moon: paletteOf('moonlight-mountain'), forest: paletteOf('black-forest'), chomper: paletteOf('chomper')
}).map(([name, { jump: [spec] }]) => {
  if (spec.plays !== 'cry') throw new Error('Nobody cries.');
  return [name, spec] as const;
});

const all: Record<string, () => Float32Array> = {
  ...Object.fromEntries(cries.flatMap(([name, spec]) => [0, 1, 2].map((sister) => [`the cry of ${name}, ${sister}`, () => cryTable(RATE, spec, sister)]))),
  'a soft heart': () => heartTable(RATE, 0.35),
  'a firm heart': () => heartTable(RATE, 1),
  'a shaker': () => shakerTable(RATE, 0),
  'a brush': () => brushTable(RATE, 0),
  'a knock': () => knockTable(RATE, 0),
  'a breath': () => swellTable(RATE, 0.54)[0],
  'the other side of the breath': () => swellTable(RATE, 0.54)[1],
  'a splash': () => splashTable(RATE),
  'a shield': () => shieldTable(RATE)
};

describe.each(Object.entries(all))('%s', (_name, make) => {
  const table = make();
  it('starts and ends at nothing and never passes 1', () => {
    const most = table.reduce((top, value) => Math.max(top, Math.abs(value)), 0);
    expect(most).toBeLessThanOrEqual(1);
    expect(most).toBeGreaterThan(0.7);
    expect(table.every(Number.isFinite)).toBe(true);
    expect(Math.abs(table[0])).toBeLessThan(1e-3);
    expect(Math.abs(table[table.length - 1])).toBeLessThan(1e-3);
  });
  it('is the same every time', () => {
    expect(make()).toEqual(table);
  });
});

describe('the heart', () => {
  it('has the body a phone can say, not only a low sweep', () => {
    const table = heartTable(RATE, 1);
    expect(share(table, 150, 400)).toBeGreaterThan(0.35);
    expect(share(table, 40, 150)).toBeGreaterThan(0.3);
    expect(share(table, 1500, 16000)).toBeLessThan(0.02);
  });
  it('rings on the tones of a round skin', () => {
    const table = heartTable(RATE, 1);
    const late = [Math.round(0.05 * RATE), Math.round(0.3 * RATE)] as const;
    for (const ratio of [1.59, 2.14]) {
      const here = at(table, SKIN_HERTZ * ratio, ...late);
      expect(here).toBeGreaterThan(at(table, SKIN_HERTZ * ratio * 1.14, ...late));
      expect(here).toBeGreaterThan(at(table, SKIN_HERTZ * ratio * 0.87, ...late));
    }
  });
  it('can be played as its low sweep and its skin, which are the whole drum again', () => {
    for (const firm of [0.35, 1]) {
      const [whole, low, skin] = (['all', 'low', 'skin'] as const).map((part) => heartTable(RATE, firm, part));
      const [ofLow, ofSkin] = (['low', 'skin'] as const).map((part) => heartShare(RATE, firm, part));
      const left = whole.map((value, i) => value - ofLow * (low[i] ?? 0) - ofSkin * (skin[i] ?? 0));
      expect(energy(left) / energy(whole)).toBeLessThan(0.05);
      // What steps back in an answer is what a phone cannot say; what stays is what it can.
      expect(share(low, 20, 150)).toBeGreaterThan(0.9);
      expect(share(skin, 150, 2000)).toBeGreaterThan(share(low, 150, 2000) * 4);
    }
  });
  it('is darker when it is soft', () => {
    expect(share(heartTable(RATE, 0.35), 350, 1500)).toBeLessThan(share(heartTable(RATE, 1), 350, 1500) * 0.7);
  });
});

describe('shaker, brush and knock', () => {
  it('keeps each in its own place of the spectrum', () => {
    expect(share(shakerTable(RATE, 1), 4500, 9500)).toBeGreaterThan(0.75);
    expect(share(brushTable(RATE, 1), 1800, 6500)).toBeGreaterThan(0.7);
    const knock = knockTable(RATE, 1);
    for (const hertz of KNOCK_HERTZ) expect(at(knock, hertz)).toBeGreaterThan(at(knock, (KNOCK_HERTZ[0] + KNOCK_HERTZ[1]) / 2 + 40));
    expect(share(knock, 700, 1700)).toBeGreaterThan(0.7);
  });
  it('is short, and there almost at once', () => {
    for (let sister = 0; sister < 7; sister += 1) {
      const table = shakerTable(RATE, sister);
      expect(table.length / RATE).toBeGreaterThan(0.03);
      expect(table.length / RATE).toBeLessThan(0.0601);
      expect(loudestAt(table)).toBeLessThan(0.02);
      expect(loudestAt(brushTable(RATE, sister))).toBeLessThan(0.035);
      expect(loudestAt(knockTable(RATE, sister))).toBeLessThan(0.005);
    }
  });
  it('gives sisters that differ and are equally loud', () => {
    const sisters = alike(Array.from({ length: 7 }, (_, sister) => shakerTable(RATE, sister)));
    const loud = sisters.map(energy);
    expect(Math.max(...loud) / Math.min(...loud)).toBeLessThan(1.25);
    for (const table of sisters) expect(table.every((value) => Math.abs(value) <= 1)).toBe(true);
    expect(sisters[0].slice(100, 200)).not.toEqual(sisters[1].slice(100, 200));
  });
});

describe('the breath', () => {
  it('grows all the way and is over at once', () => {
    const [table] = swellTable(RATE, 1.08);
    const quarter = Math.floor(table.length / 4);
    const parts = [0, 1, 2, 3].map((part) => energy(table.subarray(part * quarter, (part + 1) * quarter)));
    expect(parts[1]).toBeGreaterThan(parts[0] * 4);
    expect(parts[2]).toBeGreaterThan(parts[1] * 3);
    expect(parts[3]).toBeGreaterThan(parts[2] * 2);
    expect(loudestAt(table)).toBeGreaterThan(0.85);
  });
  it('is wide, and still there in one speaker', () => {
    const [left, right] = swellTable(RATE, 0.54);
    const together = left.reduce((sum, value, i) => sum + value * right[i], 0) / Math.sqrt(energy(left) * energy(right));
    expect(together).toBeGreaterThan(0.3);
    expect(together).toBeLessThan(0.85);
  });
});

describe('the accidents', () => {
  it('makes the bubble out of D and A', () => {
    const table = shieldTable(RATE);
    const late = [Math.round(0.15 * RATE), Math.round(0.6 * RATE)] as const;
    for (const hertz of [587.3, 881]) {
      expect(at(table, hertz, ...late)).toBeGreaterThan(5 * at(table, hertz * 1.12, ...late));
    }
  });
});

describe('the hands', () => {
  interface Played { start: number; end: number; speed: number; table: { length: number } }
  const stage = () => {
    const played: Played[] = [];
    const node = () => ({ gain: { value: 0 }, connect: (to: unknown) => to, disconnect: () => undefined });
    const kit = {
      context: {
        sampleRate: 8000,
        createGain: node,
        createBufferSource: () => ({ ...node(), playbackRate: { value: 1 }, buffer: null }),
        createBuffer: (_channels: number, length: number, rate: number) => ({
          length, duration: length / rate, getChannelData: () => new Float32Array(length)
        })
      },
      soon: (at: number) => Math.max(0.002, at),
      run: (source: { playbackRate: { value: number }; buffer: { length: number } }, start: number, end: number) =>
        played.push({ start, end, speed: source.playbackRate.value, table: source.buffer })
    } as unknown as InstrumentKit;
    return { played, drums: createPercussion(kit), out: node() as unknown as AudioNode };
  };

  it('ends a breath on its beat, whatever its length', () => {
    const { played, drums, out } = stage();
    drums.swell(out, 4, 0.2, 1.07);
    drums.swell(out, 6, 0.2, 0.5);
    drums.swell(out, 0.4, 0.2, 1);
    for (const [index, beat] of [4, 6, 0.4].entries()) expect(played[index].end).toBeCloseTo(beat, 3);
    // Too late to breathe in: better nothing.
    drums.swell(out, 0.1, 0.2, 1);
    expect(played).toHaveLength(3);
  });
  it('never uses the same shake twice in a row, and always the same ones', () => {
    const [one, other] = [stage(), stage()];
    for (let i = 0; i < 60; i += 1) for (const { drums, out } of [one, other]) drums.shake(out, 1 + i, 0.1);
    const tables = one.played.map(({ table }) => table);
    tables.forEach((table, i) => i && expect(table).not.toBe(tables[i - 1]));
    expect(new Set(tables).size).toBeGreaterThanOrEqual(5);
    expect(one.played.map(({ speed }) => speed)).toEqual(other.played.map(({ speed }) => speed));
  });
  it('asks for noise between -1 and 1 without a lean', () => {
    const next = seeded(7);
    const values = Array.from({ length: 20000 }, next);
    expect(Math.max(...values.map(Math.abs))).toBeLessThanOrEqual(1);
    expect(Math.abs(values.reduce((sum, value) => sum + value, 0) / values.length)).toBeLessThan(0.02);
  });
});

describe('the cry of a jump', () => {
  it.each(cries)('of %s', (_name, spec) => {
    for (const sister of [0, 1, 2]) {
      const table = cryTable(RATE, spec, sister);
      expect(table.length / RATE).toBeLessThanOrEqual(0.25);
      // Half of it is there within 12 ms, and most of what it says is where the tune has room.
      let top = 0;
      for (let i = 0; i < 0.012 * RATE; i += 1) top = Math.max(top, Math.abs(table[i]));
      expect(top).toBeGreaterThan(0.45);
      expect(share(table, 500, 2000)).toBeGreaterThan(0.6);
      expect(share(table, 20, 330)).toBeLessThan(0.12);
    }
    // Its sisters are made as loud as it is, and none passes 1 for that.
    const three = () => alike([0, 1, 2].map((sister) => cryTable(RATE, spec, sister)));
    for (const table of three()) for (const value of table) if (!(Math.abs(value) <= 1)) throw new Error(`${value}`);
    expect(three()).toEqual(three());
    // Never long enough on one pitch to be a note: under a semicorchea of any song.
    const [first, last] = spec.bend;
    const stays = (spec.lasts * (0.42 * Math.sqrt(0.5 / first) + 0.58 * Math.sqrt(0.5 / last)));
    expect(stays).toBeLessThan(95);
  });

  // The gesture Raúl asked for, read from the table itself: with one partial and
  // no air, the time between its crossings of zero is its pitch.
  it.each(cries)('falls to its note and rises again, like a U: %s', (_name, spec) => {
    const plain = cryTable(RATE, { ...spec, voice: [1], air: 0 }, 0);
    const period = (from: number, to: number) => {
      const at: number[] = [];
      for (let i = Math.floor(from * plain.length) + 1; i < to * plain.length; i += 1) {
        if (plain[i - 1] < 0 !== plain[i] < 0) at.push(i - plain[i] / (plain[i] - plain[i - 1]));
      }
      if (at.length < 4) throw new Error(`Too few turns between ${from} and ${to}.`);
      return (at[at.length - 1] - at[0]) / (at.length - 1);
    };
    const [begins, turns, ends] = [period(0.03, 0.17), period(0.35, 0.49), period(0.76, 0.9)];
    // A shorter period is a higher pitch: 3 % is half a semitone.
    expect(turns).toBeGreaterThan(begins * 1.03);
    expect(turns).toBeGreaterThan(ends * 1.03);
  });
});
