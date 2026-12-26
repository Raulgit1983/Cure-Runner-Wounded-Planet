/**
 * Plays every bar of `instruments/mallets.ts` offline, one note at a time, and
 * prints what an ear would check. With the dev server running and Playwright at
 * hand (it is not a dependency):
 *   PORT=5444 OUT=/some/folder/ PLAYWRIGHT=/folder/with/playwright node src/planet3d/audio/proof/mallets.mjs [bar...]
 * With OUT it also writes a scale and a tune of each, dry and in a plain room.
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const { chromium } = createRequire(`${process.env.PLAYWRIGHT ?? process.cwd()}/`)('playwright');
const RATE = 44100;
const BARS = {
  Kalimba: { notes: [48, 62, 76], tune: 0 },
  Marimba: { notes: [48, 62, 86], tune: 0 },
  Vibraphone: { notes: [53, 65, 86], tune: 0 },
  MusicBox: { notes: [72, 86, 98], tune: 12 },
  Celesta: { notes: [60, 74, 91], tune: 12 },
  Glockenspiel: { notes: [79, 91, 103], tune: 24 },
  Bell: { notes: [43, 55, 67], tune: -12 }
};
const chosen = process.argv.slice(2);
const names = chosen.length ? chosen : Object.keys(BARS);

const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (error) => console.error(String(error)));
await page.goto(`http://127.0.0.1:${process.env.PORT ?? 5444}/src/planet3d/contracts.ts`);

/** Renders notes and says how many sources and nodes they took. */
const play = async (name, notes, seconds, { extra = [], room = false } = {}) => {
  const { pcm, ...rest } = await page.evaluate(
    async ([name, notes, seconds, extra, room, rate]) => {
      const { createInstrumentKit } = await import('/src/planet3d/audio/instruments/kit.ts');
      const bars = await import('/src/planet3d/audio/instruments/mallets.ts');
      const context = new OfflineAudioContext(1, Math.ceil(seconds * rate), rate);
      let nodes = 0;
      const kit = createInstrumentKit(context);
      for (const make of ['createGain', 'createOscillator', 'createBufferSource', 'createBiquadFilter']) {
        const real = context[make].bind(context);
        context[make] = () => {
          nodes += 1;
          return real();
        };
      }
      let bytes = 0;
      const realBuffer = context.createBuffer.bind(context);
      context.createBuffer = (channels, length, at) => {
        bytes += length * 4;
        return realBuffer(channels, length, at);
      };
      const bar = bars[`create${name}`](kit, ...extra);
      const from = performance.now();
      bar.prepare(notes.map(({ midi }) => midi));
      const prepared = performance.now() - from;
      let to = context.destination;
      if (room) {
        const hall = realBuffer(1, rate * 1.6, rate);
        const data = hall.getChannelData(0);
        for (let i = 0; i < data.length; i += 1) data[i] = kit.noise.getChannelData(0)[i] * Math.exp((-4.6 * i) / data.length) * Math.min(1, i / 400);
        const wall = context.createConvolver();
        wall.buffer = hall;
        const tone = context.createBiquadFilter();
        tone.frequency.value = 3200;
        to = new GainNode(context);
        to.connect(context.destination);
        to.connect(wall).connect(tone).connect(new GainNode(context, { gain: 0.3 })).connect(context.destination);
      }
      for (const note of notes) bar(to, note);
      const data = (await context.startRendering()).getChannelData(0);
      const raw = new Uint8Array(data.buffer);
      let text = '';
      for (let i = 0; i < raw.length; i += 32768) text += String.fromCharCode(...raw.subarray(i, i + 32768));
      return { pcm: btoa(text), nodes: nodes / notes.length, bytes, prepared };
    },
    [name, notes, seconds, extra, room, RATE]
  );
  const raw = Buffer.from(pcm, 'base64');
  return { ...rest, data: new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)) };
};

const db = (value) => 20 * Math.log10(Math.max(1e-7, value));
const round = (value, digits = 1) => Number(value.toFixed(digits));
const pitchOf = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** Strength of every frequency around a moment. The window hides nothing louder than -90 dB. */
const SIZE = 1 << 15;
const spectrum = (data, middle, width) => {
  const [re, im] = [new Float64Array(SIZE), new Float64Array(SIZE)];
  const length = Math.round(width * RATE);
  const from = Math.round(middle * RATE - length / 2);
  let sum = 0;
  for (let i = 0; i < length; i += 1) {
    const turn = (2 * Math.PI * i) / length;
    const window = 0.35875 - 0.48829 * Math.cos(turn) + 0.14128 * Math.cos(2 * turn) - 0.01168 * Math.cos(3 * turn);
    // Placed in the order the butterflies want.
    let place = 0;
    for (let bit = 1, from2 = SIZE >> 1; bit < SIZE; bit <<= 1, from2 >>= 1) if (i & bit) place |= from2;
    re[place] = (data[from + i] ?? 0) * window;
    sum += window;
  }
  for (let half = 1; half < SIZE; half *= 2) {
    for (let k = 0; k < half; k += 1) {
      const [c, s] = [Math.cos((Math.PI * k) / half), -Math.sin((Math.PI * k) / half)];
      for (let i = k; i < SIZE; i += half * 2) {
        const j = i + half;
        const [x, y] = [re[j] * c - im[j] * s, re[j] * s + im[j] * c];
        re[j] = re[i] - x;
        im[j] = im[i] - y;
        re[i] += x;
        im[i] += y;
      }
    }
  }
  return Array.from({ length: SIZE / 2 }, (_, i) => (2 * Math.hypot(re[i], im[i])) / sum);
};
/** The twelve strongest partials around a moment, as [ratio, dB under the strongest]. */
const partials = (data, pitch, middle, width = 0.18) => {
  const seen = spectrum(data, middle, width);
  const top = Math.max(...seen);
  return seen
    .map((size, i) => [(i * RATE) / SIZE, size])
    .filter(([hz, size], i) => hz > pitch * 0.4 && size > top * 1e-3 && size >= seen[i - 1] && size > seen[i + 1])
    .sort((a, b) => b[1] - a[1]).slice(0, 12)
    .map(([hz, size]) => `${round(hz / pitch, 2)}:${round(db(size / top))}`).join('  ');
};
/** Loudest sample of each millisecond window long enough for one wave. */
const envelope = (data, pitch) => {
  const wave = Math.ceil(RATE / pitch);
  return (time) => {
    let most = 0;
    for (let i = Math.round(time * RATE); i < Math.round(time * RATE) + wave; i += 1) most = Math.max(most, Math.abs(data[i] ?? 0));
    return most;
  };
};
const AT = 0.1;
const measure = (data, midi, seconds) => {
  const pitch = pitchOf(midi);
  const size = envelope(data, pitch / (midi < 72 ? 2 : 1));
  const peak = data.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  const first = (share) => (data.findIndex((value) => Math.abs(value) > peak * share) / RATE - AT) * 1000;
  let fall = AT + 0.02;
  while (size(fall) > peak * 1e-3 && fall < data.length / RATE - 0.05) fall += 0.002;
  let last = data.length - 1;
  while (last > 0 && Math.abs(data[last]) < peak * 1e-3) last -= 1;
  return {
    peak: round(db(peak / 0.3)), to20: round(first(0.2), 2), to70: round(first(0.7), 1),
    fall60: round(fall - AT, 2), after: round((last / RATE - AT - seconds) * 1000)
  };
};

const toWav = (data) => {
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length * 2, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length * 2, 40);
  return Buffer.concat([head, Buffer.from(Int16Array.from(data, (v) => Math.max(-1, Math.min(1, v)) * 32767).buffer)]);
};
/** The first tune of the journey, and one bar of semicorcheas to hear whether they speak. */
const TUNE = [
  [0, 1, 64], [1, 1, 67], [2, 1, 69], [3, 1, 67], [4, 0.5, 64], [4.5, 0.5, 62], [5, 0.5, 60], [5.5, 0.5, 62], [6, 2, 64],
  ...[60, 64, 67, 72, 69, 67, 64, 62, 60, 62, 64, 67].map((midi, i) => [8 + i / 4, 0.25, midi]), [11, 1, 64], [12, 4, 60]
];
const SCALE = [60, 62, 64, 65, 67, 69, 71, 72].map((midi, i) => [i, 1, midi]).concat([[8, 4, 72]]);

for (const name of names) {
  const { notes, tune } = BARS[name];
  console.log(`\n== ${name}`);
  for (const midi of notes) {
    for (const accent of [0.15, 0.9]) {
      const { data, nodes, prepared, bytes } = await play(name, [{ at: AT, seconds: 12, midi, level: 0.3, accent }], 12.4);
      const say = { midi, touch: accent, ...measure(data, midi, 12), nodes, ms: round(prepared), kB: round(bytes / 1024) };
      say.after = undefined;
      console.log(JSON.stringify(say));
      console.log(`    20 ms  ${partials(data, pitchOf(midi), AT + 0.02, 0.04)}`);
      console.log(`   100 ms  ${partials(data, pitchOf(midi), AT + 0.1)}`);
      console.log(`   500 ms  ${partials(data, pitchOf(midi), AT + 0.5)}`);
    }
    for (const seconds of [0.14, 0.5, 2]) {
      const { data } = await play(name, [{ at: AT, seconds, midi, level: 0.3 }], seconds + 1);
      const { peak, to20, to70, after } = measure(data, midi, seconds);
      const before = envelope(data, pitchOf(midi));
      let step = 0;
      const calm = Math.round((AT + seconds) * RATE);
      for (let i = calm - 400; i < calm + 4000; i += 1) step = Math.max(step, Math.abs((data[i + 1] ?? 0) - 2 * data[i] + (data[i - 1] ?? 0)));
      console.log(`   ${seconds} s: peak ${peak} dB, 20% at ${to20} ms, 70% at ${to70} ms, at its end ${round(db(before(AT + seconds) / 0.3))} dB, -60 dB ${after} ms after, sharpest bend while damped ${round(db(step / 0.3))} dB`);
    }
  }
  const songs = { scale: SCALE, tune: TUNE };
  for (const [song, list] of Object.entries(songs)) {
    const beat = 60 / 112;
    const written = list.map(([at, beats, midi]) => ({ at: 0.1 + at * beat, seconds: beats * beat, midi: midi + tune, level: 0.3 }));
    const long = written[written.length - 1].at + 4 * beat + 1.8;
    const dry = await play(name, written, long);
    const heard = written.map((note) => {
      // The knock: the first moment the sound is a fifth of its peak above what was there.
      const from = Math.round((note.at - 0.004) * RATE);
      let begin = from;
      while (Math.abs(dry.data[begin]) < 0.06 && begin < from + 2000) begin += 1;
      return (begin / RATE - note.at) * 1000;
    });
    console.log(`   ${song}: onsets ${round(Math.min(...heard), 2)}..${round(Math.max(...heard), 2)} ms, peak ${round(db(dry.data.reduce((m, v) => Math.max(m, Math.abs(v)), 0)))} dBFS, ${dry.nodes} nodes a note, tables ${round(dry.bytes / 1024)} kB in ${round(dry.prepared)} ms`);
    if (!process.env.OUT) continue;
    writeFileSync(`${process.env.OUT}${name.toLowerCase()}-${song}.wav`, toWav(dry.data));
    writeFileSync(`${process.env.OUT}${name.toLowerCase()}-${song}-room.wav`, toWav((await play(name, written, long, { room: true })).data));
  }
}
if (names.includes('Vibraphone')) {
  const { data, nodes } = await play('Vibraphone', [{ at: AT, seconds: 4, midi: 65, level: 0.3 }], 5, { extra: [{ hz: 4.8, depth: 0.3 }] });
  const size = envelope(data, pitchOf(65));
  const sizes = Array.from({ length: 300 }, (_, i) => size(1 + i / 100));
  const tops = sizes.map((v, i) => (v > sizes[i - 1] && v >= sizes[i + 1] ? i / 100 : 0)).filter(Boolean);
  console.log(`\nmotor: ${nodes} nodes, ${round((tops.length - 1) / (tops[tops.length - 1] - tops[0]), 2)} turns a second`);
}
await browser.close();
