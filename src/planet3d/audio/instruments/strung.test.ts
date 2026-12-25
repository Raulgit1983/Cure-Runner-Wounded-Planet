import { describe, expect, it } from 'vitest';
import { FakeContext, FakeNode, FakeParam } from '../fakeContext';
import { createFeltPiano, damperTable, PIANO_RATE, pianoPartial, pianoTable, stiffnessOf } from './keys';
import { createInstrumentKit, midiToHz, type Prepared } from './kit';
import {
  CELLO_BOX,
  celloPeak,
  createCello,
  createHarp,
  createPizzicato,
  createStringEnsemble,
  createStrings,
  HARP_RATE,
  harpFall,
  harpTable,
  PIZZICATO_RATE,
  pizzicatoFall,
  pizzicatoTable,
  SECTION_BOX,
  SECTION_HEAD,
  SECTION_LOOP,
  SECTION_PLAYERS,
  SECTION_RATE,
  sectionTable
} from './strings';
import { addModes, bowed, boxAt, damp, throughBox } from './strung';

/** Strength of one frequency in a stretch of a table, through a Hann window. */
const strength = (table: Float32Array, rate: number, hz: number, from: number, seconds: number) => {
  const start = Math.round(from * rate);
  const length = Math.round(seconds * rate);
  let re = 0;
  let im = 0;
  for (let i = 0; i < length; i += 1) {
    const value = table[start + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / length));
    re += value * Math.cos((2 * Math.PI * hz * i) / rate);
    im += value * Math.sin((2 * Math.PI * hz * i) / rate);
  }
  return (4 * Math.hypot(re, im)) / length;
};
/** Where the strength is greatest near a frequency. */
const tuned = (table: Float32Array, rate: number, near: number, from = 0.05, seconds = 0.5) => {
  let best = 0;
  let most = -1;
  for (let cents = -40; cents <= 40; cents += 2) {
    const hz = near * 2 ** (cents / 1200);
    const size = strength(table, rate, hz, from, seconds);
    if (size > most) [most, best] = [size, hz];
  }
  return best;
};
const centsOff = (hz: number, wanted: number) => 1200 * Math.log2(hz / wanted);
const decibels = (value: number) => 20 * Math.log10(Math.max(1e-9, value));
const sizeOf = (table: Float32Array, rate: number, from: number, to: number) => {
  let sum = 0;
  for (let i = Math.round(from * rate); i < Math.round(to * rate); i += 1) sum += table[i] ** 2;
  return Math.sqrt(sum / ((to - from) * rate));
};
const tallest = (table: Float32Array) => table.reduce((most, value) => Math.max(most, Math.abs(value)), 0);

/** The paper context, with buffers: tables are real, sources only write down what they are told. */
class PaperContext extends FakeContext {
  sampleRate = 44100;
  readonly sources: Array<FakeNode & { playbackRate: FakeParam; buffer: AudioBuffer | null; loop: boolean }> = [];
  createBuffer = (channels: number, length: number, rate: number) => {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { duration: length / rate, length, sampleRate: rate, numberOfChannels: channels, getChannelData: (i: number) => data[i] };
  };
  createBufferSource = () => {
    const source = Object.assign(this.createOscillator(), { playbackRate: new FakeParam(), buffer: null, loop: false });
    this.sources.push(source);
    return source;
  };
}
const band = () => {
  const context = new PaperContext();
  return { context, kit: createInstrumentKit(context.asContext), out: context.out };
};

describe('a mode that rings', () => {
  it('has its frequency and loses 60 dB in the time it was given', () => {
    const table = addModes(new Float32Array(44100), 44100, [{ hz: 440, level: 1, fall: 0.8 }]);
    expect(Math.abs(centsOff(tuned(table, 44100, 440), 440))).toBeLessThan(3);
    const lost = decibels(strength(table, 44100, 440, 0.5, 0.1)) - decibels(strength(table, 44100, 440, 0.1, 0.1));
    expect(lost).toBeCloseTo(-30, 0);
    expect(table[0]).toBe(0);
  });
});

describe('the wooden box', () => {
  it('answers near 280 and 500 Hz, has its hill between 2 and 4 kHz and is dull above', () => {
    for (const box of [SECTION_BOX, CELLO_BOX]) {
      const at = (hz: number) => decibels(boxAt(box, hz).size);
      expect(at(280)).toBeGreaterThan(at(380) + 1);
      expect(at(500)).toBeGreaterThan(at(1000) + 4);
      expect(at(2700)).toBeGreaterThan(at(1100) + 4);
      expect(at(8000)).toBeLessThan(at(2700) - 9);
    }
  });
  it('is the same box in a table as on paper', () => {
    const sine = Float32Array.from({ length: 22050 }, (_, i) => Math.sin((2 * Math.PI * 500 * i) / 22050));
    const after = throughBox(sine, SECTION_BOX, 22050);
    expect(strength(after, 22050, 500, 0.4, 0.3)).toBeCloseTo(boxAt(SECTION_BOX, 500, 22050).size, 1);
  });
  it('makes the bow weaker by about 6 dB in each octave', () => {
    const partials = bowed(110, 9000);
    const octave = (n: number) => partials.slice(n - 1, 2 * n - 1).reduce((sum, value) => sum + value ** 2, 0);
    // Twice as many partials, each a quarter of the power: 3 dB less in each octave of them is 6 dB less in each one.
    const slope = decibels(Math.sqrt(octave(32) / octave(2))) / 4;
    expect(slope - 3).toBeGreaterThan(-7);
    expect(slope - 3).toBeLessThan(-5);
  });
});

describe('the felt piano', () => {
  it('has partials a little sharp, more so the higher they are', () => {
    for (const midi of [48, 60, 72]) {
      const table = pianoTable(midi);
      const stiffness = stiffnessOf(midi);
      expect(stiffness).toBeGreaterThanOrEqual(0.0002);
      expect(stiffness).toBeLessThanOrEqual(0.0011);
      for (const n of [1, 2, 3, 5]) {
        const wanted = pianoPartial(midiToHz(midi), n, stiffness);
        expect(Math.abs(centsOff(tuned(table, PIANO_RATE, wanted), wanted))).toBeLessThan(3);
      }
      expect(centsOff(pianoPartial(1, 5, stiffness), 5)).toBeGreaterThan(3);
    }
  });
  it('falls fast and then rings on', () => {
    const table = pianoTable(60);
    const loses = (from: number) => (decibels(sizeOf(table, PIANO_RATE, from, from + 0.2)) - decibels(sizeOf(table, PIANO_RATE, from + 0.4, from + 0.6))) / 0.4;
    expect(loses(0.05)).toBeGreaterThan(14);
    expect(loses(1.4)).toBeLessThan(loses(0.05) * 0.6);
  });
  it('is felt: little above 2 kHz', () => {
    const table = pianoTable(60);
    const above = [8, 9, 10, 11, 12].map((n) => strength(table, PIANO_RATE, pianoPartial(midiToHz(60), n, stiffnessOf(60)), 0.02, 0.1));
    expect(decibels(Math.max(...above) / strength(table, PIANO_RATE, midiToHz(60), 0.02, 0.1))).toBeLessThan(-18);
  });
});

describe('plucked strings', () => {
  it('are in tune', () => {
    for (const midi of [36, 48, 60]) {
      expect(Math.abs(centsOff(tuned(pizzicatoTable(midi), PIZZICATO_RATE, midiToHz(midi), 0.03, 0.3), midiToHz(midi)))).toBeLessThan(4);
      expect(Math.abs(centsOff(tuned(harpTable(midi + 12), HARP_RATE, midiToHz(midi + 12)), midiToHz(midi + 12)))).toBeLessThan(3);
    }
  });
  it('ring as long as such a string rings', () => {
    expect(pizzicatoFall(36)).toBeLessThanOrEqual(1.2);
    expect(pizzicatoFall(72)).toBeGreaterThanOrEqual(0.4);
    expect(harpFall(48)).toBeGreaterThanOrEqual(2);
    expect(harpFall(48)).toBeLessThanOrEqual(3);
    const table = pizzicatoTable(48);
    const hz = midiToHz(48);
    const lost = decibels(strength(table, PIZZICATO_RATE, hz, 0.5, 0.1)) - decibels(strength(table, PIZZICATO_RATE, hz, 0.2, 0.1));
    expect((-60 * 0.3) / lost).toBeCloseTo(pizzicatoFall(48), 1);
  });
  it('are bright for a moment and almost a sine after a quarter of a second', () => {
    for (const [table, rate, midi] of [[pizzicatoTable(48), PIZZICATO_RATE, 48], [harpTable(60), HARP_RATE, 60]] as const) {
      const over = (from: number, n: number) =>
        decibels(strength(table, rate, midiToHz(midi) * n, from, 0.05) / strength(table, rate, midiToHz(midi), from, 0.05));
      expect(over(0, 6)).toBeGreaterThan(-32);
      expect(over(0.25, 6)).toBeLessThan(-42);
      expect(over(0.25, 3)).toBeLessThan(-18);
    }
  });
});

describe('every table', () => {
  it('starts and ends at zero, stays under 1, and is the same each time', () => {
    const tables = [damperTable(), ...[36, 60, 84].flatMap((midi) => [pianoTable(midi), pizzicatoTable(midi), harpTable(midi)])];
    for (const table of tables) {
      expect(tallest(table)).toBeLessThanOrEqual(1);
      expect(tallest(table)).toBeGreaterThan(0.9);
      expect(Math.abs(table[0])).toBeLessThan(1e-6);
      expect(Math.abs(table[table.length - 1])).toBeLessThan(1e-3);
    }
    const again = (compute: () => Float32Array) => {
      const once = compute();
      return compute().every((value, i) => value === once[i]);
    };
    expect(again(() => pianoTable(60))).toBe(true);
    expect(again(() => sectionTable(56)[0])).toBe(true);
  });
});

describe('the section', () => {
  it('goes round without a seam', () => {
    for (const midi of [48, 60, 76]) {
      for (const side of sectionTable(midi)) {
        const head = Math.round(SECTION_HEAD * SECTION_RATE);
        // One sample more would be the first of the lap again: guess it from the last ones and compare.
        const end = side.length;
        const guess = (i: number) => 3 * side[i - 1] - 3 * side[i - 2] + side[i - 3];
        const jump = Math.abs(side[head] - (3 * side[end - 1] - 3 * side[end - 2] + side[end - 3]));
        let usual = 0;
        for (let i = head + 3; i < head + 4000; i += 1) usual = Math.max(usual, Math.abs(side[i] - guess(i)));
        expect(jump).toBeLessThanOrEqual(usual);
        expect(tallest(side)).toBeLessThanOrEqual(1);
      }
    }
  });
  it('is several people: apart in tune, in vibrato and in place', () => {
    expect(SECTION_PLAYERS.length).toBeGreaterThanOrEqual(3);
    expect(new Set(SECTION_PLAYERS.map(({ turns }) => turns)).size).toBe(SECTION_PLAYERS.length);
    for (const { turns, wide, off } of SECTION_PLAYERS) {
      expect(Number.isInteger(turns)).toBe(true);
      expect(turns / SECTION_LOOP).toBeGreaterThanOrEqual(5);
      expect(turns / SECTION_LOOP).toBeLessThanOrEqual(6.5);
      expect(wide).toBeGreaterThanOrEqual(10);
      expect(wide).toBeLessThanOrEqual(15);
      expect(Math.abs(off)).toBeLessThan(10);
    }
    const [left, right] = sectionTable(60);
    let both = 0;
    for (let i = 20000; i < left.length; i += 1) both += left[i] * right[i];
    const alike = both / ((left.length - 20000) * sizeOf(left, 1, 20000, left.length) * sizeOf(right, 1, 20000, left.length));
    expect(alike).toBeGreaterThan(0.1);
    expect(alike).toBeLessThan(0.85);
  });
});

describe('played', () => {
  const notes = { cello: createCello, strings: createStrings, pizzicato: createPizzicato, harp: createHarp, piano: createFeltPiano };
  it('every note begins when it is asked for and is over with its value', () => {
    for (const make of Object.values(notes)) {
      for (const seconds of [0.15, 0.6, 2]) {
        const { context, kit, out } = band();
        make(kit)(out, { at: 1, seconds, midi: 60, level: 0.3 });
        expect(Math.min(...context.oscillators.map(({ startsAt }) => startsAt))).toBe(1);
        for (const { endsAt } of context.oscillators) expect(endsAt).toBeLessThanOrEqual(1 + seconds + 0.07);
        expect(context.nodes.length).toBeLessThanOrEqual(10 + CELLO_BOX.length);
        const kept = make === createCello ? CELLO_BOX.length : 0;
        context.goTo(5);
        expect(context.nodes.filter(({ connected }) => connected)).toHaveLength(kept);
      }
    }
  });
  it('a note asked for late still sounds whole at the start', () => {
    const { context, kit, out } = band();
    context.currentTime = 2;
    createHarp(kit)(out, { at: 1.9, seconds: 1, midi: 60, level: 0.3 });
    expect(context.sources[0].startsAt).toBeCloseTo(2.002, 5);
  });
  it('computes a table once for the notes near it, ahead of the first', () => {
    const { context, kit, out } = band();
    const play: Prepared = createFeltPiano(kit);
    play.prepare?.([59, 60, 61]);
    for (const midi of [59, 60, 61]) play(out, { at: 1, seconds: 0.3, midi, level: 0.3 });
    expect(new Set(context.sources.map(({ buffer }) => buffer)).size).toBe(1);
    expect(context.sources.map(({ playbackRate }) => Math.round(1200 * Math.log2(playbackRate.value)))).toEqual([-100, 0, 100]);
  });
  it('a softer note is darker', () => {
    for (const make of [createFeltPiano, createHarp, createPizzicato, createStrings]) {
      const { context, kit, out } = band();
      const play = make(kit);
      play(out, { at: 0, seconds: 1, midi: 60, level: 0.3, accent: 1 });
      play(out, { at: 0, seconds: 1, midi: 60, level: 0.1, accent: 0 });
      const [loud, soft] = context.nodes.filter(({ type }) => type === 'lowpass').map(({ frequency }) => frequency.value);
      expect(soft).toBeLessThan(loud * 0.6);
    }
  });
  it('the box of the cello does not make one note louder than another', () => {
    for (const midi of [36, 43, 50, 57, 64]) expect(celloPeak(midi)).toBeGreaterThan(0.5);
  });
  it('a string still ringing is damped, one that is over is left alone', () => {
    const gain = new FakeParam();
    expect(damp(gain as unknown as AudioParam, 1, 2, 0.5)).toBe(1.5);
    expect(gain.moves).toHaveLength(0);
    expect(damp(gain as unknown as AudioParam, 1, 0.5, 2)).toBeLessThan(1.6);
    expect(gain.moves).toHaveLength(1);
  });
});

describe('the pad', () => {
  const pad = () => {
    const made = band();
    const strings = createStringEnsemble(made.kit, made.out);
    const sounding = (at: number) => made.context.sources.filter(({ startsAt, endsAt }) => startsAt <= at && endsAt > at).length;
    return { ...made, strings, sounding };
  };
  it('holds a chord with one source for each note and keeps the bow of a note that stays', () => {
    const { context, strings, sounding } = pad();
    strings.chord(1, [52, 55, 62]);
    expect(context.sources).toHaveLength(0);
    strings.open(1);
    expect(sounding(1.1)).toBe(3);
    strings.chord(3, [52, 57, 60]);
    // Two new bows; the old two are still heard while they begin.
    expect(context.sources).toHaveLength(5);
    expect(sounding(3.3)).toBe(5);
    expect(sounding(5)).toBe(3);
  });
  it('can slide to the next chord without a new bow', () => {
    const { context, strings } = pad();
    strings.open(0);
    strings.chord(1, [52, 57, 60]);
    strings.chord(3, [50, 55, 59], 'glide');
    expect(context.sources).toHaveLength(3);
    const rates = context.sources.map(({ playbackRate }) => Math.round(1200 * Math.log2(playbackRate.read(9) / playbackRate.value)));
    expect(rates).toEqual([-200, -200, -100]);
  });
  it('is silent in a rest and takes the same chord up again', () => {
    const { strings, sounding } = pad();
    strings.chord(1, [52, 55, 62]);
    strings.open(1);
    strings.close(2, false);
    expect(sounding(2.3)).toBe(0);
    strings.open(3);
    expect(sounding(3.1)).toBe(3);
  });
  it('comes back with the first chord after a pause', () => {
    const { context, kit, strings, sounding } = pad();
    strings.chord(1, [52, 55, 62]);
    strings.open(1);
    context.currentTime = 2;
    kit.hush(2.2);
    strings.hush();
    context.currentTime = 6;
    strings.chord(6, [52, 55, 62]);
    expect(sounding(6.1)).toBe(3);
  });
  it('opens with the light and only touches its knobs when the light changes', () => {
    const { context, strings } = pad();
    const tone = context.nodes.find(({ type }) => type === 'lowpass');
    for (let i = 0; i < 60; i += 1) strings.light(i / 60, 0.5);
    expect(tone?.frequency.moves).toHaveLength(1);
    strings.light(2, 1);
    expect(tone?.frequency.read(9)).toBeGreaterThan(4500);
  });
});
