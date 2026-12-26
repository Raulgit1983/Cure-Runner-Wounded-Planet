/**
 * Measures the strings and the piano, note by note, and writes them for the ear.
 * With the dev server running and Playwright at hand (it is not a dependency):
 *   PORT=5443 OUT=/some/folder/ node src/planet3d/audio/proof/strung.mjs [instrument...]
 * With OUT it also writes WAV files. Levels are in decibels.
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const { chromium } = createRequire(`${process.env.PLAYWRIGHT ?? process.cwd()}/`)('playwright');
const RATE = 44100;
const RANGES = {
  strings: [55, 64, 76], cello: [36, 48, 60], pizzicato: [36, 48, 62], harp: [48, 64, 79], piano: [48, 64, 79]
};
const wanted = process.argv.slice(2);
const names = wanted.length ? wanted : Object.keys(RANGES);
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (error) => console.error(String(error)));
await page.goto(`http://127.0.0.1:${process.env.PORT ?? 5443}/src/planet3d/contracts.ts`);
const ask = async (what, ...args) => {
  const { sound, ...rest } = await page.evaluate(
    async ([what, args]) => {
      const proof = await import('/src/planet3d/audio/proof/strung.ts');
      const { channels, ...rest } = await proof[what](...args);
      const both = new Float32Array(channels[0].length * 2);
      channels.forEach((channel, side) => channel.forEach((value, i) => (both[i * 2 + side] = value)));
      const bytes = new Uint8Array(both.buffer);
      let sound = '';
      for (let i = 0; i < bytes.length; i += 32768) sound += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return { ...rest, sound: btoa(sound) };
    },
    [what, args]
  );
  const bytes = Buffer.from(sound, 'base64');
  return { ...rest, data: new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4) };
};
const save = (file, data, loud = 1) => {
  if (!process.env.OUT) return;
  const head = Buffer.alloc(44);
  const pcm = Buffer.from(Int16Array.from(data, (v) => Math.max(-1, Math.min(1, v * loud)) * 32767).buffer);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + pcm.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(2, 22);
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 4, 28);
  head.writeUInt16LE(4, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(pcm.length, 40);
  writeFileSync(`${process.env.OUT}${file}.wav`, Buffer.concat([head, pcm]));
};

const hzOf = (midi) => 440 * 2 ** ((midi - 69) / 12);
const db = (value) => Math.round(200 * Math.log10(Math.max(1e-7, value))) / 10;
const ms = (seconds) => Math.round(seconds * 10000) / 10;
/** Strength of one frequency around a moment, seen through a Hann window. */
const toneAt = (x, middle, hz, wide = 0.09) => {
  const n = Math.round(wide * RATE);
  const from = Math.round(middle * RATE - n / 2);
  let re = 0;
  let im = 0;
  for (let i = 0; i < n; i += 1) {
    const value = (x[from + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
    re += value * Math.cos((2 * Math.PI * hz * i) / RATE);
    im += value * Math.sin((2 * Math.PI * hz * i) / RATE);
  }
  return (4 * Math.hypot(re, im)) / n;
};
const partialsAt = (x, middle, pitch) =>
  Array.from({ length: 12 }, (_, i) => {
    let most = 0;
    for (let shift = -0.01; shift <= 0.012; shift += 0.002) most = Math.max(most, toneAt(x, middle, pitch * (i + 1) * (1 + shift)));
    return most;
  });
/** The tallest sample of each turn of the string. */
const outline = (x, pitch) => {
  const step = Math.max(8, Math.round(RATE / pitch / 2));
  const tops = [];
  for (let i = 0; i < x.length; i += step) {
    let top = 0;
    for (let k = i; k < Math.min(x.length, i + step); k += 1) top = Math.max(top, Math.abs(x[k]));
    tops.push(top);
  }
  return { tops, step: step / RATE };
};
/** What the hand does to a held note: how fast, how wide in cents each way, and from when. */
const trembles = (x, pitch) => {
  const wide = Math.round(Math.max(0.05, 5 / pitch) * RATE);
  const every = 0.01;
  const turned = [];
  for (let t = 0.03; t < 1.9; t += every) {
    let re = 0;
    let im = 0;
    const from = Math.round(t * RATE) - (wide >> 1);
    for (let i = 0; i < wide; i += 1) {
      const value = (x[from + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / wide));
      const angle = (2 * Math.PI * pitch * (from + i)) / RATE;
      re += value * Math.cos(angle);
      im -= value * Math.sin(angle);
    }
    turned.push(Math.atan2(im, re));
  }
  const cents = turned.slice(1).map((angle, i) => {
    const step = ((angle - turned[i] + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
    return (1200 / Math.log(2)) * (step / (2 * Math.PI * every * pitch));
  });
  const swing = (list) => (Math.max(...list) - Math.min(...list)) / 2;
  const late = cents.slice(100, 180);
  const middle = late.reduce((sum, value) => sum + value, 0) / late.length;
  const crossings = late.filter((value, i) => i && value > middle !== late[i - 1] > middle).length;
  return { rate: crossings / 2 / 0.8, cents: Math.round(swing(late)), before300ms: Math.round(swing(cents.slice(6, 26))), off: Math.round(middle * 10) / 10 };
};
/** Strength of each octave, the loudest being 0. */
const bandsOf = (x) => {
  const bands = [125, 250, 500, 1000, 2000, 4000, 8000].map((hz) => {
    let sum = 0;
    for (let f = hz / Math.SQRT2; f < hz * Math.SQRT2; f += 10) sum += toneAt(x, 1.2, f, 0.1) ** 2;
    return Math.sqrt(sum);
  });
  return bands.map((band) => Math.round(db(band / Math.max(...bands))));
};
const HELD = ['strings', 'cello'];
const measure = (name, x, { seconds, midi, level }) => {
  const pitch = hzOf(midi);
  const { tops, step } = outline(x, pitch);
  const peak = Math.max(...tops);
  const early = Math.max(...tops.slice(0, Math.ceil(0.2 / step)));
  let start = 0;
  while (Math.abs(x[start]) < early * 0.03) start += 1;
  let risen = 0;
  while (Math.abs(x[risen]) < early * 0.7) risen += 1;
  let last = tops.length - 1;
  while (last > 0 && tops[last] < peak * 0.001) last -= 1;
  const first = Math.min(0.1, seconds * 0.6);
  const top = partialsAt(x, first, pitch);
  const loudest = Math.max(...top);
  const report = {
    midi, seconds, asked: level, peak: db(peak / level), startMs: ms(start / RATE), to70Ms: ms(risen / RATE),
    goneAfterEndMs: ms((last + 1) * step - seconds),
    at100: top.map((value) => Math.round(db(value / loudest)))
  };
  if (seconds > 0.7) {
    report.at250 = partialsAt(x, 0.25, pitch).slice(0, 6).map((value) => Math.round(db(value / loudest)));
    const later = partialsAt(x, 0.5, pitch);
    report.at500 = later.map((value) => Math.round(db(value / loudest)));
    // Between the partials there is only bow, breath and wood.
    const between = [2.5, 4.5, 6.5].map((n) => toneAt(x, 0.5, pitch * n));
    report.floor = db(Math.max(...between) / Math.max(...later));
    const power = (from, to) => Math.sqrt(x.slice(from * RATE, to * RATE).reduce((sum, v) => sum + v * v, 0) / ((to - from) * RATE));
    report.body = db(power(0.05, 0.6) / level);
    if (HELD.includes(name)) {
      if (name === 'cello') report.trembles = trembles(x, pitch);
      report.bands = bandsOf(x);
      // How far five players against each other let it sink and rise while it is held.
      const held = Array.from({ length: 28 }, (_, i) => db(power(0.3 + i * 0.05, 0.4 + i * 0.05)));
      report.wavers = [Math.min(...held), Math.max(...held)].map((value) => Math.round(value - db(power(0.3, 1.8))));
      return report;
    }
    // Seconds until it would have fallen 60 dB, from what it loses early and late.
    const falls = (a, b) => Math.round((60 * (b - a) * 10) / Math.max(0.01, db(power(a, a + 0.1)) - db(power(b, b + 0.1)))) / 10;
    report.fallEarly = falls(0.03, 0.33);
    if (seconds > 1.6) report.fallLate = falls(0.8, 1.5);
  }
  let above = 0;
  let all = 0;
  for (let hz = pitch / 2; hz < 11000; hz += pitch / 2) {
    const size = toneAt(x, 0.05, hz, 0.09) ** 2;
    all += size;
    if (hz > 2000) above += size;
  }
  report.over2k = Math.round(10 * Math.log10(above / all));
  return report;
};

const results = {};
const print = (name, rows) => {
  results[name] = rows;
  console.log(`\n== ${name}`);
  for (const row of rows) console.log(JSON.stringify(row));
};
for (const name of names.filter((name) => RANGES[name])) {
  const notes = [];
  for (const midi of RANGES[name]) {
    for (const [level, accent] of [[0.3, 1], [0.12, 0.2]]) for (const seconds of [0.16, 2]) notes.push({ midi, level, accent, seconds });
  }
  const apart = 3;
  const { data, first, perNote } = await ask('renderNotes', name, notes.map((note, i) => ({ ...note, at: 0.01 + i * apart })), notes.length * apart);
  const rows = notes.map((note, i) => {
    const from = Math.round((0.01 + i * apart) * RATE);
    const mono = Float32Array.from({ length: (apart - 0.05) * RATE }, (_, k) => (data[(from + k) * 2] + data[(from + k) * 2 + 1]) / 2);
    return measure(name, mono, note);
  });
  print(name, [{ nodesPerNote: Math.round(perNote * 100) / 100, firstNote: first }, ...rows]);
  // For the ear: a scale, then four bars of the first song's tune, dry and in a room.
  const middle = { strings: 0, cello: -12, pizzicato: -12, harp: 0, piano: 0 }[name];
  const beat = 60 / 92;
  const scale = [60, 62, 64, 65, 67, 69, 71, 72].map((midi, i) => ({ at: 0.1 + i * beat, seconds: beat, midi: midi + middle, level: 0.3, accent: i % 4 ? 0.6 : 0.9 }));
  const tune = [[64, 1], [67, 0.5], [69, 0.5], [67, 1], [64, 1], [62, 1], [60, 1], [62, 2], [64, 1], [67, 1], [69, 0.5], [72, 0.5], [69, 1], [67, 3], [60, 1]];
  let at = 0.1 + 9 * beat;
  const song = tune.map(([midi, beats], i) => {
    const note = { at, seconds: beats * beat, midi: midi + middle, level: 0.3, accent: i % 3 ? 0.6 : 0.95 };
    at += beats * beat;
    return note;
  });
  for (const room of [false, true]) {
    const ear = await ask('renderNotes', name, [...scale, ...song], at + 2, room);
    save(`${name}${room ? '-room' : '-dry'}`, ear.data, room ? 1.6 : 2);
  }
}

if (!wanted.length || wanted.includes('ensemble')) {
  const bar = (4 * 60) / 92;
  // The four chords of the first version, twice bowed and twice sliding, from dark to light.
  const chords = [[52, 55, 62], [52, 57, 60], [50, 57, 60], [50, 55, 57]];
  const steps = Array.from({ length: 16 }, (_, i) => ({
    at: 0.1 + i * bar, midis: chords[i % 4], how: i % 8 < 4 ? 'bow' : 'glide', light: i / 15, open: i === 0
  }));
  const end = 0.1 + 16 * bar;
  steps.push({ at: end, close: 'rings' });
  const { data, nodes, sources } = await ask('renderPad', steps, end + 4);
  const mono = Float32Array.from({ length: data.length / 2 }, (_, i) => (data[i * 2] + data[i * 2 + 1]) / 2);
  const level = (x, from, to) => Math.sqrt(x.slice(from * RATE, to * RATE).reduce((sum, v) => sum + v * v, 0) / ((to - from) * RATE));
  const bars = Array.from({ length: 16 }, (_, i) => {
    const from = 0.1 + i * bar;
    const steady = level(mono, from + 0.9, from + bar - 0.1);
    // The weakest twentieth of a second around the change of chord, against the bar before it.
    let gap = Infinity;
    if (i) for (let t = from - 0.05; t < from + 0.5; t += 0.05) gap = Math.min(gap, level(mono, t, t + 0.1));
    const spectrum = [];
    for (let hz = 100; hz < 9000; hz += 12) spectrum.push([hz, toneAt(mono, from + 1.5, hz, 0.12) ** 2]);
    const all = spectrum.reduce((sum, [, p]) => sum + p, 0);
    return {
      bar: i + 1, how: steps[i].how, light: Math.round((i / 15) * 100) / 100, level: db(steady),
      weakestAtChange: i ? Math.round((db(gap) - db(steady)) * 10) / 10 : 'begins',
      centre: Math.round(spectrum.reduce((sum, [hz, p]) => sum + hz * p, 0) / all)
    };
  });
  let l = 0, r = 0, lr = 0, peak = 0;
  for (let i = 0; i < data.length; i += 2) {
    l += data[i] ** 2;
    r += data[i + 1] ** 2;
    lr += data[i] * data[i + 1];
    peak = Math.max(peak, Math.abs(data[i]), Math.abs(data[i + 1]));
  }
  print('ensemble', [{ nodes, sources, chords: 16, peak: db(peak), leftAgainstRight: Math.round((100 * lr) / Math.sqrt(l * r)) / 100 }, ...bars]);
  save('ensemble-dry', data, 2);
  save('ensemble-room', (await ask('renderPad', steps, end + 4, true)).data, 1.6);
}
if (!wanted.length || wanted.includes('costs')) {
  const costs = await page.evaluate(async () => (await import('/src/planet3d/audio/proof/strung.ts')).costs());
  print('tables', Object.entries(costs).map(([table, cost]) => ({ table, ms: Math.round(cost.ms * 10) / 10, firstMs: Math.round(cost.first * 10) / 10, kB: Math.round(cost.kB) })));
}
if (process.env.OUT) writeFileSync(`${process.env.OUT}numbers.json`, JSON.stringify(results, null, 1));
await browser.close();
