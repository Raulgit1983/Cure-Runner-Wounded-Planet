import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  type Texture
} from 'three';
import { between, createRandom, type Random } from '../core/random';

/**
 * The paper and the pencil, made at runtime.
 *
 * `detail` (tiles): R = long pencil strokes, G = crossed strokes for shadow,
 * B = paper grain. `patina` (tiles): three independent soft clouds used for
 * watercolour blotches, rust and highlights.
 */
export interface PencilTextures {
  detail: Texture;
  patina: Texture;
}

const DETAIL_SIZE = 512;
const PATINA_SIZE = 128;

const strokeLayer = (random: Random, angle: number, count: number, spread: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = DETAIL_SIZE;
  canvas.height = DETAIL_SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('2D canvas unavailable');
  context.fillStyle = '#000';
  context.fillRect(0, 0, DETAIL_SIZE, DETAIL_SIZE);
  context.lineCap = 'round';
  for (let i = 0; i < count; i += 1) {
    const x = random() * DETAIL_SIZE;
    const y = random() * DETAIL_SIZE;
    const heading = angle + between(random, -spread, spread);
    const length = between(random, 60, 190);
    const bow = between(random, -9, 9);
    const dx = (Math.cos(heading) * length) / 2;
    const dy = (Math.sin(heading) * length) / 2;
    context.strokeStyle = `rgba(255,255,255,${between(random, 0.12, 0.5).toFixed(3)})`;
    context.lineWidth = between(random, 0.8, 2.6);
    // Drawn on every neighbouring tile so the seams never show.
    for (let ox = -1; ox <= 1; ox += 1) {
      for (let oy = -1; oy <= 1; oy += 1) {
        const cx = x + ox * DETAIL_SIZE;
        const cy = y + oy * DETAIL_SIZE;
        if (cx < -110 || cy < -110 || cx > DETAIL_SIZE + 110 || cy > DETAIL_SIZE + 110) continue;
        context.beginPath();
        context.moveTo(cx - dx, cy - dy);
        context.quadraticCurveTo(cx - dy * 0.1 + bow, cy + dx * 0.1 + bow, cx + dx, cy + dy);
        context.stroke();
      }
    }
  }
  return context.getImageData(0, 0, DETAIL_SIZE, DETAIL_SIZE).data;
};

/** Periodic value noise, summed over octaves. */
const cloudLayer = (random: Random, size: number, baseCells: number, octaves: number) => {
  const field = new Float32Array(size * size);
  let amplitude = 0.5;
  let cells = baseCells;
  for (let octave = 0; octave < octaves; octave += 1) {
    const lattice = Array.from({ length: cells * cells }, () => random());
    for (let y = 0; y < size; y += 1) {
      const v = (y / size) * cells;
      const y0 = Math.floor(v);
      const fy = v - y0;
      const sy = fy * fy * (3 - 2 * fy);
      for (let x = 0; x < size; x += 1) {
        const u = (x / size) * cells;
        const x0 = Math.floor(u);
        const fx = u - x0;
        const sx = fx * fx * (3 - 2 * fx);
        const at = (ix: number, iy: number) => lattice[(iy % cells) * cells + (ix % cells)];
        const top = at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx;
        const bottom = at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx;
        field[y * size + x] += (top * (1 - sy) + bottom * sy) * amplitude;
      }
    }
    amplitude *= 0.5;
    cells *= 2;
  }
  let low = Infinity;
  let high = -Infinity;
  for (const value of field) {
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  return field.map((value) => (value - low) / (high - low));
};

const finish = (data: Uint8Array, size: number, anisotropy: number) => {
  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
};

export const createPencilTextures = (anisotropy: number): PencilTextures => {
  const random = createRandom(41);
  const strokes = strokeLayer(random, 0.5, 620, 0.16);
  const crossed = strokeLayer(random, -0.75, 520, 0.2);
  const detail = new Uint8Array(DETAIL_SIZE * DETAIL_SIZE * 4);
  for (let i = 0; i < detail.length; i += 4) {
    detail[i] = strokes[i];
    detail[i + 1] = crossed[i];
    detail[i + 2] = Math.floor(random() * 255);
    detail[i + 3] = 255;
  }

  const clouds = [0, 1, 2].map(() => cloudLayer(random, PATINA_SIZE, 4, 5));
  const patina = new Uint8Array(PATINA_SIZE * PATINA_SIZE * 4);
  for (let i = 0; i < PATINA_SIZE * PATINA_SIZE; i += 1) {
    patina[i * 4] = clouds[0][i] * 255;
    patina[i * 4 + 1] = clouds[1][i] * 255;
    patina[i * 4 + 2] = clouds[2][i] * 255;
    patina[i * 4 + 3] = 255;
  }

  return {
    detail: finish(detail, DETAIL_SIZE, anisotropy),
    patina: finish(patina, PATINA_SIZE, 1)
  };
};
