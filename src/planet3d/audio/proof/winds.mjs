/**
 * Plays the winds offline, note by note, and prints what an ear would check.
 * It needs no server; Playwright must be at hand (it is not a dependency):
 *   OUT=/some/folder/ node src/planet3d/audio/proof/winds.mjs [clarinet bass flute brass flugel muted organ]
 * With OUT it also writes a scale, a tune and a small band as WAV files.
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const RATE = 44100;
const { OUT } = process.env;
const { chromium } = createRequire(`${process.env.PLAYWRIGHT ?? process.cwd()}/`)('playwright');
const bundle = await build({
  bundle: true, write: false, format: 'iife', globalName: 'band', target: 'es2022',
  stdin: {
    resolveDir: fileURLToPath(new URL('../instruments/', import.meta.url)), loader: 'ts',
    contents: "export * from './kit'; export * from './winds';"
  }
});
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (error) => console.error(String(error)));
await page.addScriptTag({ content: bundle.outputFiles[0].text });

/** `parts`: { player, notes }. `air` 0 takes the breath away, `room` adds a plain one. */
const render = async (parts, seconds, { air = 1, room = false } = {}) => {
  const { data, nodes, ms } = await page.evaluate(async ([parts, seconds, air, room, RATE]) => {
    const context = new OfflineAudioContext(1, Math.ceil(seconds * RATE), RATE);
    let nodes = 0;
    for (const make of ['createGain', 'createBufferSource', 'createBiquadFilter', 'createOscillator']) {
      const real = context[make].bind(context);
      context[make] = () => ((nodes += 1), real());
    }
    const kit = band.createInstrumentKit(context);
    if (!air) kit.noise.getChannelData(0).fill(0);
    const players = {
      clarinet: band.createClarinet, bass: band.createBassClarinet, flute: band.createFlute,
      brass: band.createSoftBrass, flugel: (k) => band.createSoftBrass(k, 0), muted: (k) => band.createSoftBrass(k, 1), organ: band.createReedOrgan
    };
    const out = new GainNode(context);
    out.connect(context.destination);
    if (room) {
      const walls = context.createBuffer(1, RATE * 1.4, RATE);
      const samples = walls.getChannelData(0);
      const noise = band.createInstrumentKit(context).noise.getChannelData(0);
      let dull = 0;
      for (let i = 0; i < samples.length; i += 1) {
        dull += (noise[i] - dull) * (0.1 + 0.5 * Math.exp(-i / (0.2 * RATE)));
        samples[i] = dull * Math.exp(-i / (0.26 * RATE)) * Math.min(1, i / 500);
      }
      const hall = new ConvolverNode(context, { buffer: walls });
      out.connect(hall).connect(new GainNode(context, { gain: 0.35 })).connect(context.destination);
    }
    nodes = 0;
    const from = performance.now();
    for (const { player, notes } of parts) {
      const play = players[player](kit);
      for (const note of notes) play(out, note);
    }
    const ms = performance.now() - from;
    const bytes = new Uint8Array((await context.startRendering()).getChannelData(0).buffer);
    let data = '';
    for (let i = 0; i < bytes.length; i += 32768) data += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return { data: btoa(data), nodes, ms };
  }, [parts, seconds, air, room, RATE]);
  const bytes = Buffer.from(data, 'base64');
  return { samples: new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)), nodes, ms };
};

const db = (value) => 20 * Math.log10(Math.max(1e-9, value));
const round = (value, digits = 1) => Number(value.toFixed(digits));
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const rms = (x, from, to) => Math.sqrt(x.subarray(from, to).reduce((sum, v) => sum + v * v, 0) / (to - from));
/** How strong one frequency is around a moment. */
const strength = (x, frequency, centre, length) => {
  let re = 0;
  let im = 0;
  let sum = 0;
  const from = Math.round(centre - length / 2);
  for (let i = 0; i < length; i += 1) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / length);
    const angle = (2 * Math.PI * frequency * i) / RATE;
    const value = w * (x[from + i] ?? 0);
    re += value * Math.cos(angle);
    im += value * Math.sin(angle);
    sum += w;
  }
  return (2 * Math.hypot(re, im)) / sum;
};
const partials = (x, midi, at) => {
  const length = Math.round(Math.max(0.06, 8 / hz(midi)) * RATE);
  const all = Array.from({ length: 12 }, (_, k) => (hz(midi) * (k + 1) < RATE / 2 ? db(strength(x, hz(midi) * (k + 1), at * RATE, length)) : -99));
  return all.map((value) => Math.round(value - all[0]));
};
const highpass = (x, corner) => {
  let y = Float64Array.from(x);
  const w = (2 * Math.PI * corner) / RATE;
  const alpha = Math.sin(w) / Math.SQRT2;
  const c = Math.cos(w);
  const out = new Float64Array(y.length);
  for (let i = 0; i < y.length; i += 1) {
    out[i] = (((1 + c) / 2) * (y[i] - 2 * (y[i - 1] ?? 0) + (y[i - 2] ?? 0)) + 2 * c * (out[i - 1] ?? 0) - (1 - alpha) * (out[i - 2] ?? 0)) / (1 + alpha);
  }
  return out;
};

const AT = 0.1;
const measure = async (player, midi, level, seconds) => {
  const one = [{ player, notes: [{ at: AT, seconds, midi, level }] }];
  const { samples: x, nodes } = await render(one, seconds + 0.6);
  const { samples: dry } = await render(one, seconds + 0.6, { air: 0 });
  const start = AT * RATE;
  const end = Math.round((AT + seconds) * RATE);
  const top = (list, from, to) => list.subarray(Math.round(from), Math.round(to)).reduce((most, v) => Math.max(most, Math.abs(v)), 0);
  const early = top(x, start, start + 0.06 * RATE);
  const held = top(x, start + 0.06 * RATE, Math.min(end - 0.05 * RATE, start + 0.2 * RATE));
  const first = (size, from) => { let i = Math.round(from); while (Math.abs(x[i]) < size && i < end) i += 1; return ((i - start) / RATE) * 1000; };
  let last = x.length - 1;
  const loudest = top(x, 0, x.length);
  while (Math.abs(x[last]) < loudest / 1000) last -= 1;
  const steady = top(x, end - 0.08 * RATE, end - 0.045 * RATE);
  let heard = end;
  while (Math.abs(x[heard]) < steady * 0.2) heard -= 1;
  const air = x.map((v, i) => v - dry[i]);
  const row = {
    midi, level, seconds, nodes,
    peak: round(db(loudest / level)),
    onset20: round(first(early * 0.2, start - 200)), to70: round(first(held * 0.7, start - 200)),
    lasts: round((heard - start) / RATE / seconds, 3),
    under60after: round(((last - end) / RATE) * 1000)
  };
  if (seconds >= 1) {
    const [from, to] = [start + 0.1 * RATE, start + 0.6 * RATE].map(Math.round);
    row.breath = round(db(rms(air, from, to) / rms(dry, from, to)));
    row.phone = round(db(rms(highpass(highpass(x, 350), 350), from, to) / rms(x, from, to)));
    row.at100 = partials(dry, midi, AT + 0.1).join(' ');
    row.at500 = partials(dry, midi, AT + 0.5).join(' ');
  }
  return row;
};

const RANGE = { clarinet: [52, 60, 67, 72, 79, 84], bass: [36, 43, 48, 55], flute: [60, 72, 79, 84], brass: [55, 60, 67, 74], flugel: [60, 67], muted: [60, 67], organ: [48, 60, 67, 76] };
const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(RANGE);
for (const player of wanted) {
  console.log(`\n${player}`);
  for (const midi of RANGE[player]) {
    for (const level of [0.3, 0.08]) console.log(JSON.stringify(await measure(player, midi, level, 1.2)).replace(/"/g, ''));
  }
  for (const seconds of [0.134, 0.268, 0.536, 1.071]) console.log(JSON.stringify(await measure(player, RANGE[player][1], 0.3, seconds)).replace(/"/g, ''));
}

if (OUT) {
  const save = (name, samples) => {
    const pcm = Buffer.from(Int16Array.from(samples, (v) => Math.max(-1, Math.min(1, v)) * 32767).buffer);
    const head = Buffer.alloc(44);
    head.write('RIFF', 0); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16);
    head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 2, 28);
    head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(pcm.length, 40);
    writeFileSync(`${OUT}${name}.wav`, Buffer.concat([head, pcm]));
  };
  const beat = 60 / 112;
  const LOW = { clarinet: 60, bass: 36, flute: 72, brass: 60, flugel: 60, muted: 60, organ: 60 };
  const line = (notes, level, from = 0.2) => {
    let at = from;
    return notes.map(([midi, beats, accent]) => {
      const note = { at, seconds: beats * beat, midi, level, accent };
      at += beats * beat;
      return note;
    });
  };
  // The door of the first world: five notes, four bars.
  const tune = [[64, 1, 0.7], [67, 0.5], [69, 0.5], [67, 1, 0.6], [64, 1], [62, 0.5], [60, 0.5], [62, 1], [64, 2, 0.6],
    [64, 1, 0.7], [67, 0.25], [69, 0.25], [67, 0.25], [69, 0.25], [72, 1, 0.9], [69, 1], [67, 1.5], [64, 0.5], [62, 1], [60, 3, 0.4]];
  const scale = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79].map((midi) => [midi, 1]);
  for (const player of wanted) {
    const up = (notes) => notes.map(([midi, ...rest]) => [midi - 60 + LOW[player], ...rest]);
    save(`${player}-scale`, (await render([{ player, notes: line(up(scale), 0.4) }], 8)).samples);
    const played = [{ player, notes: line(up(tune), 0.45) }];
    save(`${player}-tune`, (await render(played, 13)).samples);
    save(`${player}-tune-room`, (await render(played, 13, { room: true })).samples);
  }
  const chords = [[52, 55, 62], [52, 57, 60], [50, 57, 60], [48, 55, 64]];
  const roots = [36, 45, 38, 43];
  const bars = chords.map((_, bar) => 0.2 + bar * 4 * beat);
  const organ = bars.flatMap((at, bar) => chords[bar].map((midi) => ({ at, seconds: 4 * beat, midi, level: 0.06 })));
  const bass = bars.flatMap((at, bar) => [
    { at, seconds: 1.5 * beat, midi: roots[bar], level: 0.2 }, { at: at + 2 * beat, seconds: beat, midi: roots[bar] + (bar === 3 ? -7 : 7), level: 0.15 }
  ]);
  const { samples, nodes, ms } = await render(
    [{ player: 'clarinet', notes: line(tune, 0.4) }, { player: 'organ', notes: organ }, { player: 'bass', notes: bass }], 13, { room: true });
  save('band', samples);
  console.log(`\nthe small band: ${tune.length + organ.length + bass.length} notes, ${nodes} nodes, ${round(ms)} ms to build, tables included`);
}
await browser.close();
