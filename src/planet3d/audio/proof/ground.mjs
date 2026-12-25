/**
 * Renders percussion, space and electronics one by one, as 32-bit stereo WAV.
 * With the dev server running and Playwright at hand:
 *   PORT=5445 OUT=/some/folder/ node src/planet3d/audio/proof/ground.mjs [scene...]
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const { chromium } = createRequire(`${process.env.PLAYWRIGHT ?? process.cwd()}/`)('playwright');
const RATE = Number(process.env.RATE ?? 44100);
const wavOf = (data) => {
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(3, 20);
  head.writeUInt16LE(2, 22);
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 8, 28);
  head.writeUInt16LE(8, 32);
  head.writeUInt16LE(32, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
};

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.error(String(error)));
  await page.goto(`http://127.0.0.1:${process.env.PORT ?? 5445}/src/planet3d/contracts.ts`);
  const names = process.argv.slice(2);
  const all = await page.evaluate(async () => Object.keys((await import('/src/planet3d/audio/proof/ground.ts')).scenes));
  for (const name of names.length ? names : all) {
    const { text, rendering } = await page.evaluate(
      async ([scene, rate]) => {
        const { left, right, rendering } = await (await import('/src/planet3d/audio/proof/ground.ts')).render(scene, rate);
        const both = new Float32Array(left.length * 2);
        for (let i = 0; i < left.length; i += 1) {
          both[2 * i] = left[i];
          both[2 * i + 1] = right[i];
        }
        const bytes = new Uint8Array(both.buffer);
        let text = '';
        for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
        return { text: btoa(text), rendering };
      },
      [name, RATE]
    );
    writeFileSync(`${process.env.OUT ?? './'}${name}.wav`, wavOf(Buffer.from(text, 'base64')));
    console.log(`${name}: rendered in ${Math.round(rendering)} ms`);
  }
  for (let turn = 0; turn < 2; turn += 1) {
    console.log(JSON.stringify(await page.evaluate(async () => (await import('/src/planet3d/audio/proof/ground.ts')).cost())));
  }
} finally {
  await browser.close();
}
