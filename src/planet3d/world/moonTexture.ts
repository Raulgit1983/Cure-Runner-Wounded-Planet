import { CanvasTexture, SRGBColorSpace } from 'three';
import moonUrl from '@/assets/worlds/moonlight-mountain/runtime/moonlight-portrait-v2.webp';
import { clamp01, smoothstep } from '../core/random';

/** Mateo's plate, from which the moon is cut: to download before anything is built. */
export const moonDrawings: readonly string[] = [moonUrl];

/**
 * The approved Moonlight Mountain moon, cropped at runtime. The mountain hides
 * part of it, so hidden pixels are filled from the same moon turned upside
 * down, and what is still hidden from its own flat cream.
 */
const MOON = { x: 517, y: 447, radius: 239 };
const SIZE = 512;

/** Outline of the mountain in the source, with a margin for its ink line. */
const MOUNTAIN: ReadonlyArray<readonly [number, number]> = [
  [270, 640], [330, 610], [366, 545], [405, 500], [441, 440], [476, 495], [520, 418],
  [547, 402], [581, 340], [614, 445], [634, 478], [648, 575], [690, 615], [760, 700], [270, 700]
];

const insideMountain = (x: number, y: number) => {
  let inside = false;
  for (let i = 0, j = MOUNTAIN.length - 1; i < MOUNTAIN.length; j = i, i += 1) {
    const [xi, yi] = MOUNTAIN[i];
    const [xj, yj] = MOUNTAIN[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

/** 1 where the moon is really visible, fading over a few pixels. */
const visibility = (x: number, y: number) => {
  const reach = 12;
  let clear = 0;
  const samples = 12;
  if (insideMountain(x, y)) return 0;
  for (let i = 0; i < samples; i += 1) {
    const angle = (i / samples) * Math.PI * 2;
    if (!insideMountain(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach)) clear += 1;
  }
  return clear / samples;
};

export const createMoonTexture = (image: HTMLImageElement) => {
  const source = document.createElement('canvas');
  const crop = MOON.radius * 2;
  source.width = crop;
  source.height = crop;
  const read = source.getContext('2d', { willReadFrequently: true });
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const write = canvas.getContext('2d');
  if (!read || !write) throw new Error('2D canvas unavailable');
  read.drawImage(image, MOON.x - MOON.radius, MOON.y - MOON.radius, crop, crop, 0, 0, crop, crop);
  const from = read.getImageData(0, 0, crop, crop).data;
  const output = write.createImageData(SIZE, SIZE);
  const pixel = (x: number, y: number, channel: number) => from[(y * crop + x) * 4 + channel];
  const cream = [236, 222, 200];

  for (let py = 0; py < SIZE; py += 1) {
    for (let px = 0; px < SIZE; px += 1) {
      const sx = Math.min(crop - 1, Math.floor((px / SIZE) * crop));
      const sy = Math.min(crop - 1, Math.floor((py / SIZE) * crop));
      const ox = sx + MOON.x - MOON.radius;
      const oy = sy + MOON.y - MOON.radius;
      const seen = visibility(ox, oy);
      const mx = crop - 1 - sx;
      const my = crop - 1 - sy;
      const mirrored = seen < 1 ? visibility(mx + MOON.x - MOON.radius, my + MOON.y - MOON.radius) : 0;
      const at = (py * SIZE + px) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        const under = cream[channel] * (1 - mirrored) + pixel(mx, my, channel) * mirrored;
        output.data[at + channel] = under * (1 - seen) + pixel(sx, sy, channel) * seen;
      }
      const r = Math.hypot(px - SIZE / 2, py - SIZE / 2) / (SIZE / 2);
      output.data[at + 3] = 255 * clamp01(1 - smoothstep(0.972, 0.99, r));
    }
  }
  write.putImageData(output, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};
