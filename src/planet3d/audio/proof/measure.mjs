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
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { against, BANDS, fallOf, foldOf, loudnessOf, readWav, round, spectrumOf } from './listen.mjs';

const { chromium } = createRequire(`${process.env.PLAYWRIGHT ?? process.cwd()}/`)('playwright');
const { VARIANT: variant, PARTS: wantParts, PHONE: wantPhone } = process.env;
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
      const { left, right, lead, finaleAt, seconds, data } = await proof.render(id, options);
      const { bpm } = songs[id];
      window.kept = Int16Array.from({ length: left.length * 2 }, (_, i) => Math.max(-1, Math.min(1, (i % 2 ? right : left)[i >> 1])) * 32767);
      const heads = options.dry ? proof.timing(data, lead, bpm) : [];
      const notes = lead.map(({ from, beats, midi, value }) => ({ from, seconds: (beats * 60) / bpm, midi, value }));
      return { frames: left.length, finaleAt, seconds, notes, heads };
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

const line = (values) => values.map((value) => String(value).padStart(6)).join(' ');
for (const id of chapters) {
  const mix = await render(id, 'mix', {});
  const tune = await render(id, 'lead', { only: 'lead', straight: true });
  const band = await render(id, 'band', { without: 'lead', straight: true });
  const hands = await render(id, 'dry', { only: 'lead', straight: true, dry: true });
  const [heard, sung, played] = [mix, tune, band].map(({ path }) => readWav(path));
  const { bands, sides, side } = spectrumOf(heard);
  const { lufs, range, peak } = loudnessOf(mix.path);
  const fold = foldOf(heard);
  const late = hands.heads.map((head) => head.late * 1000).sort((a, b) => a - b);
  const lengths = {};
  for (const { value, lasts, seconds } of hands.heads) (lengths[value] ??= []).push(lasts / seconds);
  const report = {
    song: `${id}${variant ? ` ${variant}` : ''}`,
    seconds: round(mix.seconds),
    lufs, range, peak,
    // Of the tune alone, 110, 210 and 410 ms after each of its notes.
    fall: fallOf(sung, tune.notes),
    bands, sides, side, ...fold,
    band: against(played, sung),
    late: { middle: round(late[late.length >> 1], 2), least: round(late[0], 2), most: round(late[late.length - 1], 2) },
    lengths: Object.fromEntries(Object.entries(lengths).map(([value, list]) => [value, round(list.reduce((a, b) => a + b, 0) / list.length, 3)]))
  };
  console.log(`\n${report.song}: ${report.seconds} s, ${lufs} LUFS (range ${range}), true peak ${peak} dB, ${tune.notes.length} heads`);
  console.log(`  tune, 110/210/410 ms after its strike  ${line(report.fall.falls)}   over ${report.fall.notes} notes`);
  console.log(`  bands ${BANDS.map(([low, high]) => `${low}-${high}`).join(' / ')}`);
  console.log(`    energy against the whole  ${line(bands)}`);
  console.log(`    side against middle       ${line(sides)}   all ${side}, alike ${fold.alike}, one speaker ${fold.mono} dB`);
  console.log(`  band against tune, both sounding  ${report.band?.level} dB`);
  console.log(`  heads late by ${report.late.least} to ${report.late.most} ms (middle ${report.late.middle}); sounds / written ${JSON.stringify(report.lengths)}`);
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
  if (process.env.OUT) {
    writeFileSync(join(out, `${name}-${id}.json`), JSON.stringify({ ...report, finaleAt: mix.finaleAt, notes: tune.notes }, null, 1));
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', mix.path, '-codec:a', 'libmp3lame', '-q:a', '2', mix.path.replace('.wav', '.mp3')]);
  }
}
await browser.close();
if (!process.env.OUT) rmSync(out, { recursive: true, force: true });
