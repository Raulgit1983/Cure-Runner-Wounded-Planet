/**
 * Renders the four songs offline and prints what an ear would check.
 * With the dev server running and Playwright at hand (it is not a dependency):
 *   PORT=5403 OUT=/some/folder/ node src/planet3d/audio/proof/measure.mjs [chapter...]
 * With OUT it also writes the songs as WAV files.
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const { chromium } = createRequire(`${process.env.PLAYWRIGHT ?? process.cwd()}/`)('playwright');
const ids = process.argv.slice(2);
const chapters = ids.length ? ids : ['wounded-planet', 'moonlight-mountain', 'black-forest', 'chomper'];
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (error) => console.error(String(error)));
await page.route('**/*formsubmit*', (route) => route.abort());
// Any small file of the server will do: the page only has to share its origin.
await page.goto(`http://127.0.0.1:${process.env.PORT ?? 5403}/src/planet3d/contracts.ts`);

const toWav = (pcm) => {
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + pcm.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(44100, 24);
  head.writeUInt32LE(88200, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([head, pcm]);
};

for (const id of chapters) {
  const { wav, ...report } = await page.evaluate(
    async ([id, wantWav]) => {
      const proof = await import('/src/planet3d/audio/proof/render.ts');
      const { songs } = await import('/src/planet3d/scores/songs.ts');
      const round = (value, digits = 1) => Number(value.toFixed(digits));
      const { bpm } = songs[id];
      const whole = await proof.render(id);
      const mix = proof.levels(whole.data);
      const phone = proof.levels((await proof.render(id, { phone: true })).data);
      const clumsy = id === 'chomper' ? null : proof.levels((await proof.render(id, { trips: true })).data);
      const parts = {};
      let heads = [];
      let leadPowers = [];
      for (const only of proof.PARTS) {
        const alone = await proof.render(id, { only });
        const { peak, level, powers } = proof.levels(alone.data);
        const small = proof.levels((await proof.render(id, { only, phone: true })).data);
        parts[only] = { peak: round(peak), level: round(level), phone: round(small.level) };
        if (only === 'lead') {
          heads = proof.timing(alone.data, alone.lead, bpm);
          leadPowers = powers;
        }
        // How far the lead stands above it in the moments when both sound.
        const both = powers.map((power, i) => [power, leadPowers[i]]).filter(([a, b]) => a > 1e-7 && b > 1e-6);
        const sum = (index) => both.reduce((total, pair) => total + pair[index], 0);
        if (only !== 'lead' && both.length) parts[only].under = round(10 * Math.log10(sum(1) / sum(0)));
      }
      const late = heads.map((head) => head.late * 1000).sort((a, b) => a - b);
      const values = {};
      for (const { value, lasts } of heads) (values[value] ??= []).push(lasts);
      const mean = (list) => list.reduce((total, value) => total + value, 0) / list.length;
      const quarter = mean(values.quarter);
      const lengths = Object.fromEntries(
        Object.entries(values).map(([value, list]) => [value, `${round(mean(list) * 1000)} ms x${list.length} = ${round(mean(list) / quarter, 3)}`])
      );
      let wav = '';
      if (wantWav) {
        const bytes = new Uint8Array(Int16Array.from(whole.data, (v) => Math.max(-1, Math.min(1, v)) * 32767).buffer);
        for (let i = 0; i < bytes.length; i += 32768) wav += String.fromCharCode(...bytes.subarray(i, i + 32768));
        wav = btoa(wav);
      }
      return {
        song: id,
        seconds: round(whole.seconds),
        finaleAt: round(whole.finaleAt),
        heads: heads.length,
        onsetMs: { first: round(late[0]), middle: round(late[late.length >> 1]), last: round(late[late.length - 1]) },
        lengths,
        mix: { peak: round(mix.peak), level: round(mix.level), clipped: mix.clipped, phone: round(phone.level) },
        withStumbles: clumsy && { peak: round(clumsy.peak), clipped: clumsy.clipped },
        parts,
        wav
      };
    },
    [id, Boolean(process.env.OUT)]
  );
  console.log(JSON.stringify(report, null, 1).replace(/\n {3,}/g, ' ').replace(/\n {2}\}/g, ' }'));
  if (wav) writeFileSync(`${process.env.OUT}${id}.wav`, toWav(Buffer.from(wav, 'base64')));
}
await browser.close();
