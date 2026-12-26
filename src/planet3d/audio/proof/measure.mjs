/**
 * Renders songs offline, faster than they are played, and prints what an
 * engineer with ears measured in the first ones. Nobody hears anything here.
 * With the dev server running and Playwright at hand (it is not a dependency):
 *
 *   PORT=5403 OUT=/some/folder/ VARIANT=b node src/planet3d/audio/proof/measure.mjs [chapter...]
 *
 * Writes OUT/NAME-<chapter>-mix.wav (the song), -lead.wav (the tune alone) and
 * -band.wav (everything but the tune), stereo at 44.1 kHz, and -mix.mp3.
 *   VARIANT  a, b or c: which band plays on the first planet
 *   NAME     begins the names of the files; the variant, if there is none
 *   PARTS=1  every part of the band alone too, against the tune
 *   PHONE=1  what is left on a small speaker
 *   CHILD=1  the same song as a child plays it: misses, stumbles, begins again
 *   QUICK=1  only the song, its answers and its phrases
 *   MOVES=1  nothing but one line for whoever plays perfectly and, with CHILD=1, one for the child:
 *            loudness, peak, sources, tables, and how his jumps and hits stand against the tune
 * With OUT, everything is also written to NAME-<chapter>.json; `astra` in it has
 * the names and the units of the engineer's own tables.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { against, BANDS, beatIn, cut, fallOf, gestureOf, loudnessOf, movesOf, programOf, readWav, round, spectrumOf } from './listen.mjs';

const { chromium } = createRequire(`${process.env.PLAYWRIGHT ?? process.cwd()}/`)('playwright');
const { VARIANT: variant, PARTS: wantParts, PHONE: wantPhone, CHILD: wantChild, QUICK: quick, MOVES: onlyMoves } = process.env;
const name = process.env.NAME ?? variant ?? 'song';
const ids = process.argv.slice(2);
const chapters = ids.length ? ids : ['wounded-planet', 'moonlight-mountain', 'black-forest', 'chomper'];
const out = process.env.OUT ?? mkdtempSync(join(tmpdir(), 'songs-'));
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (error) => console.error(String(error)));
await page.route('**/*formsubmit*', (route) => route.abort());
// Any small file of the server will do: the page only has to share its origin.
await page.goto(`http://127.0.0.1:${process.env.PORT ?? 5403}/src/planet3d/contracts.ts`);

const wavOf = (pcm) => {
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + pcm.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(2, 22);
  head.writeUInt32LE(44100, 24);
  head.writeUInt32LE(44100 * 4, 28);
  head.writeUInt16LE(4, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([head, pcm]);
};

/** Renders one thing, writes it as a file and brings back its path and what was sung. */
const render = async (id, stem, options) => {
  const { frames, ...info } = await page.evaluate(
    async ([id, options]) => {
      const proof = await import('/src/planet3d/audio/proof/render.ts');
      const { songs } = await import('/src/planet3d/scores/songs.ts');
      const { left, right, lead, memory, stretches, story, after, finaleAt, seconds, data } = await proof.render(id, options);
      const { bpm } = songs[id];
      window.kept = Int16Array.from({ length: left.length * 2 }, (_, i) => Math.max(-1, Math.min(1, (i % 2 ? right : left)[i >> 1])) * 32767);
      const heads = options.dry ? proof.timing(data, lead, bpm) : [];
      const timed = (list) => list.map(({ from, beats, midi, value }) => ({ from, seconds: (beats * 60) / bpm, midi, value }));
      return { frames: left.length, finaleAt, seconds, notes: timed(lead), answers: timed(memory), stretches, story, after, heads, beat: 60 / bpm };
    },
    [id, { ...options, ...(variant ? { variant } : {}) }]
  );
  const pieces = [];
  for (let from = 0; from < frames * 2; from += 1 << 21) {
    const text = await page.evaluate((from) => {
      const bytes = new Uint8Array(window.kept.slice(from, from + (1 << 21)).buffer);
      let read = '';
      for (let i = 0; i < bytes.length; i += 32768) read += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return btoa(read);
    }, from);
    pieces.push(Buffer.from(text, 'base64'));
  }
  const path = join(out, `${name}-${id}-${stem}.wav`);
  writeFileSync(path, wavOf(Buffer.concat(pieces)));
  return { path, ...info };
};

const line = (values, digits = 1) => values.map((value) => (typeof value === 'number' ? value.toFixed(digits) : String(value)).padStart(6)).join(' ');
const less = (one, other) => one.map((value, index) => value - other[index]);
const WINDOWS = ['antes', 'respuesta', 'después'];
/** The two bars before an answer, the answer, and the two bars after it. */
const windowsOf = (path, whole, { from, to }) => {
  const long = to - from;
  return Object.fromEntries(WINDOWS.map((name, index) => {
    const { LUFS, TP, absolute, HP300 } = programOf(path, whole, from + (index - 1) * long, from + index * long);
    return [name, { LUFS, TP, absolute, HP300 }];
  }));
};
const rowOf = ({ absolute, LUFS, TP, HP300 }) => [...absolute, LUFS, TP, HP300];
const HEAD = '  20-60 60-250 250-500 500-2k 2-5k 5-16k   LUFS     TP  HP300';

/** What he does with his body, against the tune. Always in the mix; here it is also taken apart. */
const movesIn = async (id, player, { path, after, story, notes }) => {
  const stem = async (name, options) => readWav((await render(id, `${player}-${name}`, { player, straight: true, ...options })).path);
  const moves = movesOf({
    tune: await stem('lead', { only: 'lead' }), band: await stem('band', { without: 'lead' }),
    jumps: await stem('jump', { only: 'jump' }), hits: await stem('cue', { only: 'cue' })
  }, notes, story);
  const { lufs, peak } = loudnessOf(path);
  const result = { ...moves, lufs, peak, sources: after.most, tables: round(after.tables, 2) };
  console.log(`  ${player} ${id}${variant ? ` ${variant}` : ''}: ${JSON.stringify(result)}`);
  return result;
};

for (const id of chapters) {
  if (onlyMoves) {
    const report = {};
    for (const player of wantChild ? ['perfect', 'child'] : ['perfect']) report[player] = await movesIn(id, player, await render(id, `${player}-mix`, { player }));
    if (process.env.OUT) writeFileSync(join(out, `${name}-${id}-moves.json`), JSON.stringify(report, null, 1));
    continue;
  }
  const mix = await render(id, 'mix', {});
  const heard = readWav(mix.path);
  const whole = programOf(mix.path, heard);
  const report = {
    song: `${id}${variant ? ` ${variant}` : ''}`,
    seconds: round(mix.seconds),
    lufs: whole.LUFS, range: whole.LRA, peak: whole.TP,
    bands: whole.bands, sides: whole.width, side: whole.SM, mono: whole.mono, alike: whole.rho,
    sources: mix.after.most,
    astra: { ...whole }
  };
  console.log(`\n${report.song}: ${report.seconds} s, ${whole.LUFS} LUFS (range ${whole.LRA}), true peak ${whole.TP} dB, crest ${whole.crest}, rms ${whole.rms}, ${mix.notes.length} heads`);
  console.log(`  bands ${BANDS.map(([low, high]) => `${low}-${high}`).join(' / ')}`);
  console.log(`    energy against the whole  ${line(whole.bands)}`);
  console.log(`    absolute, dBFS            ${line(whole.absolute)}`);
  console.log(`    side against middle       ${line(whole.width)}   all ${whole.SM}, alike ${whole.rho}, one speaker ${whole.mono} dB`);
  console.log(`  sounding at once: ${mix.after.most} at ${round(mix.after.when)} s, ${mix.after.stay} of them for the whole song`);

  console.log(`  the limiter holds back ${round(mix.after.held.most)} dB at the most, more than half a dB in ${round(mix.after.held.share * 100)} % of the song`);
  report.held = mix.after.held;

  if (mix.stretches.length) {
    const phrases = mix.stretches.map((stretch, index) => {
      const { from, to } = stretch;
      const sources = mix.after.over.slice(Math.floor(from * 50), Math.floor(to * 50)).sort((a, b) => a - b);
      return { ...stretch, sources: { median: sources[sources.length >> 1], most: sources[sources.length - 1] }, label: `${index + 1} ${stretch.name}`, ...programOf(mix.path, heard, from, to) };
    });
    report.stretches = phrases.map(({ label, from, to, sources }) => ({ label, from, to, sources }));
    report.astra.tramos = Object.fromEntries(phrases.map(({ label, from, to, name, answering, open, sources, ...fields }) => [label, fields]));
    console.log('  phrase by phrase: LUFS, bands against the whole, side against middle, sounds at once');
    for (const { label, LUFS, bands, SM, sources } of phrases) console.log(`    ${label.padEnd(8)} ${line([LUFS])}  ${line(bands)}  ${line([SM])}  ${line([sources.median, sources.most], 0)}`);
    const spread = (band) => {
      const sorted = [...phrases].sort((a, b) => a.bands[band] - b.bands[band]);
      const [least, most] = [sorted[0], sorted[sorted.length - 1]];
      return { by: round(most.bands[band] - least.bands[band]), barest: least.label, brightest: most.label };
    };
    const run = phrases.filter(({ name }) => !name.startsWith('end'));
    const meanOf = (list) => 10 * Math.log10(list.reduce((sum, { LUFS }) => sum + 10 ** (LUFS / 10), 0) / list.length);
    const third = Math.round(run.length / 3);
    report.arc = { presence: spread(4), air: spread(5), growth: round(meanOf(run.slice(-third)) - meanOf(run.slice(0, third))) };
    for (const [name, key] of [['2-5k', 'presence'], ['5-16k', 'air']]) {
      const { by, barest, brightest } = report.arc[key];
      console.log(`    ${name} moves ${by} dB: least in ${barest}, most in ${brightest}`);
    }
    console.log(`    the last third is ${report.arc.growth} LU over the first`);
  }

  const answers = mix.stretches.filter(({ answering }) => answering);
  if (answers.length) {
    const flat = await render(id, 'flat', { flat: true });
    const still = readWav(flat.path);
    const others = await render(id, 'others', { without: ['lead', 'memory'], straight: true });
    const pulse = readWav(others.path);
    const [singing, striking] = [await render(id, 'part-memory', { only: 'memory', straight: true }), await render(id, 'part-figure', { only: 'figure', straight: true })].map(({ path }) => readWav(path));
    report.answers = [];
    report.astra.respuestas = [];
    console.log(`  answers, dBFS${' '.repeat(12)}${HEAD}`);
    for (const [index, stretch] of answers.entries()) {
      const { from, to, open } = stretch;
      const windows = windowsOf(mix.path, heard, stretch);
      const plain = windowsOf(flat.path, still, stretch);
      const moved = Object.fromEntries(WINDOWS.map((name) => [name, less(rowOf(windows[name]), rowOf(plain[name])).map((value) => round(value, 2))]));
      const change = less(rowOf(windows.respuesta), rowOf(windows.antes)).map((value) => round(value, 2));
      const both = against(cut(striking, from, to), cut(singing, from, to));
      const beats = { all: beatIn(pulse, from, to, mix.beat), phone: beatIn(pulse, from, to, mix.beat, 300) };
      report.answers.push({ from: round(from, 2), open, change, moved, figure: both?.level, beats });
      report.astra.respuestas.push({ ...windows, diferencia: change, sin_hueco: plain });
      console.log(`    ${index + 1}${open ? ' (nobody sings)' : ''} at ${round(from, 2)} s`);
      for (const name of WINDOWS) console.log(`      ${name.padEnd(18)} ${line(rowOf(windows[name]))}`);
      console.log(`      answer - before    ${line(change)}   (his -10.7 -6.5 +0.6 +0.1 +3.5 +2.8 | -0.3 -6.8 +0.3)`);
      console.log(`      what the room does: before ${line(moved.antes.slice(0, 6), 2)} | answer ${line(moved.respuesta.slice(0, 6), 1)} | after ${line(moved['después'].slice(0, 6), 2)}`);
      console.log(`      figure against memory ${both?.level} dB; the beat without the memory: ${['all', 'phone'].map((what) => `${what} at ${beats[what].at} ms, ${beats[what].beats} of ${beats[what].of}, ${beats[what].clear} times the off-beat`).join('; ')}`);
    }
    if (!process.env.OUT) for (const { path } of [flat, others]) rmSync(path);
  }

  if (!quick) {
    const tune = await render(id, 'lead', { only: 'lead', straight: true });
    const band = await render(id, 'band', { without: 'lead', straight: true });
    const hands = await render(id, 'dry', { only: 'lead', straight: true, dry: true });
    const [sung, played, alone] = [tune, band, hands].map(({ path }) => readWav(path));
    const late = hands.heads.map((head) => head.late * 1000).sort((a, b) => a - b);
    const lengths = {};
    for (const { value, lasts, seconds } of hands.heads) (lengths[value] ??= []).push(lasts / seconds);
    // Of the tune alone, 110, 210 and 410 ms after each of its notes.
    report.fall = fallOf(sung, tune.notes);
    report.band = against(played, sung);
    report.late = { middle: round(late[late.length >> 1], 2), least: round(late[0], 2), most: round(late[late.length - 1], 2) };
    report.lengths = Object.fromEntries(Object.entries(lengths).map(([value, list]) => [value, round(list.reduce((a, b) => a + b, 0) / list.length, 3)]));
    console.log(`  tune, 110/210/410 ms after its strike  ${line(report.fall.falls)}   over ${report.fall.notes} notes`);
    console.log(`  band against tune, both sounding  ${report.band?.level} dB`);
    console.log(`  heads late by ${report.late.least} to ${report.late.most} ms (middle ${report.late.middle}); sounds / written ${JSON.stringify(report.lengths)}`);
    if (mix.answers.length) {
      const remembering = await render(id, 'dry-memory', { only: 'memory', straight: true, dry: true });
      const inside = tune.notes.filter(({ from, seconds }) => seconds > 0.4 && from < mix.finaleAt);
      report.gestures = { tune: gestureOf(alone, inside), memory: gestureOf(readWav(remembering.path), mix.answers.filter(({ seconds }) => seconds > 0.4)) };
      for (const [who, { notes, fifth, four, rise, d14 }] of Object.entries(report.gestures)) {
        console.log(`  ${who.padEnd(6)} crosses a fifth of its peak at ${fifth} ms and four fifths at ${four}: rise ${rise}, back to a fifth ${Number.isFinite(d14) ? `${d14} ms later` : 'never'} (${notes} notes)`);
      }
    }
    report.moves = await movesIn(id, 'perfect', mix);
    report.notes = tune.notes;
    report.finaleAt = mix.finaleAt;
    if (wantParts) {
      report.parts = {};
      const names = await page.evaluate(async () => (await import('/src/planet3d/audio/proof/render.ts')).PARTS);
      for (const part of names) {
        if (part === 'lead') continue;
        const { path } = await render(id, `part-${part}`, { only: part, straight: true });
        const sound = readWav(path);
        const both = against(sound, sung);
        report.parts[part] = { ...both, bands: spectrumOf(sound).bands };
        console.log(`  ${part.padEnd(7)} ${both ? `${line([both.level])} dB against the tune, ${both.seconds} s together` : 'never with the tune'}`);
        if (!process.env.OUT) rmSync(path);
      }
    }
    if (wantPhone) {
      for (const [what, options] of [['mix', {}], ['lead', { only: 'lead' }]]) {
        const { path } = await render(id, `phone-${what}`, { ...options, phone: true });
        const small = loudnessOf(path).lufs;
        report[`phone ${what}`] = round(small - loudnessOf(what === 'mix' ? mix.path : tune.path).lufs);
        console.log(`  a phone loses ${report[`phone ${what}`]} dB of the ${what}`);
      }
    }
  }

  if (wantChild) {
    const child = await render(id, 'child', { player: 'child' });
    const { story, after } = child;
    const sound = readWav(child.path);
    const song = programOf(child.path, sound);
    const last = programOf(child.path, sound, child.seconds - 1.2, child.seconds);
    /** The sharpest corner in the wave: a click is one that no instrument makes. */
    const corner = ({ left, right }) => {
      let most = 0;
      for (const side of [left, right]) for (let i = 2; i < side.length; i += 1) most = Math.max(most, Math.abs(side[i] - 2 * side[i - 1] + side[i - 2]));
      return round(most, 4);
    };
    report.child = { story, after, seconds: round(child.seconds), LUFS: song.LUFS, TP: song.TP, corner: corner(sound), perfect: corner(heard), end: last.rms };
    console.log(`  a child: ${story.caught} of ${story.heads} heads, ${story.stumbles} stumbles, ${story.shields} shielded, ${story.laps} laps, ${round(child.seconds)} s`);
    console.log(`    ${song.LUFS} LUFS (perfect ${whole.LUFS}), true peak ${song.TP} dB (perfect ${whole.TP}), sharpest corner ${report.child.corner} (perfect ${report.child.perfect})`);
    console.log(`    answers ${child.stretches.filter(({ answering }) => answering).map(({ open }) => (open ? 'open' : 'sung')).join(', ')}; at most ${after.most} sources at ${round(after.when)} s, ${after.stay} stay`);
    report.child.moves = await movesIn(id, 'child', child);
    console.log(`    at the end ${after.away} of ${after.volumes} volumes away from where they stand, ${after.late} old sounds still there, ${last.rms} dBFS`);
  }
  if (process.env.OUT) {
    writeFileSync(join(out, `${name}-${id}.json`), JSON.stringify(report, null, 1));
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', mix.path, '-codec:a', 'libmp3lame', '-q:a', '2', mix.path.replace('.wav', '.mp3')]);
  }
}
await browser.close();
if (!process.env.OUT) rmSync(out, { recursive: true, force: true });
