import { CanvasTexture, Color, SRGBColorSpace } from 'three';
import type { PlanetPalette } from '../content/worldConfig';
import { between, createRandom, type Random } from '../core/random';
import { roundedBox } from '../core/roundedBox';
import { GeometryBuilder } from '../render/GeometryBuilder';
import { directionFrom, PLASTER, PLASTER_SPOTS, type PlanetLayout } from './planetLayout';
import { tangentFrame, toVector, wrap, type TangentFrame } from './surface';

/**
 * The marks Mateo drew on the panels. They are real geometry, not a texture, so
 * the ink stays crisp however close the camera gets.
 */
type Point = readonly [number, number];

const INK_HEIGHT = 0.014;

const ribbon = (
  builder: GeometryBuilder,
  frame: TangentFrame,
  points: Point[],
  widthAt: (t: number) => number,
  options: { colour: Color; height: number; light?: number; start?: number }
) => {
  const first = builder.count;
  points.forEach((point, index) => {
    const before = points[Math.max(0, index - 1)];
    const after = points[Math.min(points.length - 1, index + 1)];
    const dx = after[0] - before[0];
    const dy = after[1] - before[1];
    const length = Math.hypot(dx, dy) || 1;
    const t = index / (points.length - 1);
    const half = widthAt(t) / 2;
    for (const side of [1, -1]) {
      builder.vertex({
        position: wrap(
          frame,
          point[0] - (dy / length) * half * side,
          point[1] + (dx / length) * half * side,
          options.height
        ),
        normal: frame.up,
        colour: options.colour,
        mark: [t * 3, side * 0.5],
        light: [options.light ?? -1, -1],
        along: (options.start ?? 0) + t * (1 - (options.start ?? 0))
      });
    }
  });
  builder.grid(first, points.length, 2, true);
};

/** A jagged walk with a few branches. */
const walk = (random: Random, from: Point, heading: number, length: number, jag: number) => {
  const points: Point[] = [from];
  let [x, y] = from;
  let direction = heading;
  let travelled = 0;
  while (travelled < length) {
    const step = between(random, 0.13, 0.34);
    direction += between(random, -jag, jag);
    // Pull back towards the original heading so cracks cross the panel.
    direction += (heading - direction) * 0.22;
    x += Math.cos(direction) * step;
    y += Math.sin(direction) * step;
    points.push([x, y]);
    travelled += step;
  }
  return points;
};

export const createInkGeometry = (layout: PlanetLayout, palette: PlanetPalette) => {
  const random = createRandom(905);
  const builder = new GeometryBuilder();
  const ink = new Color(palette.ink);
  const pencil = new Color('#4f5a52');
  const hollow = new Color('#5d463f');
  // Ring hubs get the two extra pencil circles they have in the drawing.
  for (const hub of layout.hubs) {
    const frame = tangentFrame(toVector(hub.direction), random() * 6.28);
    for (const [share, rise, width] of [[0.9, 0.93, 0.03], [0.645, 0.9, 0.04]] as const) {
      const wobble = random() * 6.28;
      const from = random() * 6.28;
      const sweep = Math.PI * 2 * between(random, 0.86, 1.02);
      const circle = Array.from({ length: 48 }, (_, i): Point => {
        const theta = from + (i / 47) * sweep;
        const radius = hub.radius * share * (1 + 0.012 * Math.sin(theta * 3 + wobble));
        return [Math.cos(theta) * radius, Math.sin(theta) * radius];
      });
      ribbon(builder, frame, circle, (t) => width * (0.55 + 0.6 * Math.sin(t * Math.PI)), {
        colour: ink,
        height: hub.height * rise + 0.03
      });
    }
  }
  for (const panel of layout.panels) {
    const frame = tangentFrame(toVector(panel.centre), random() * 6.28);
    const cracks = 2 + Math.floor(random() * 2);
    for (let i = 0; i < cracks; i += 1) {
      const heading = random() * Math.PI * 2;
      const length = between(random, 1.1, 3);
      const start: Point = [
        -Math.cos(heading) * length * 0.5 + between(random, -1.5, 1.5),
        -Math.sin(heading) * length * 0.5 + between(random, -1.5, 1.5)
      ];
      const trunk = walk(random, start, heading, length, 0.95);
      const width = between(random, 0.034, 0.056);
      ribbon(builder, frame, trunk, (t) => width * Math.min(1, 0.2 + t * 6) * (1 - t * 0.85), { colour: ink, height: INK_HEIGHT });
      for (let branch = 0; branch < 3; branch += 1) {
        const at = trunk[Math.floor(between(random, 0.2, 0.85) * (trunk.length - 1))];
        const twig = walk(
          random,
          at,
          heading + (random() < 0.5 ? 1 : -1) * between(random, 0.6, 1.2),
          between(random, 0.35, 0.95),
          0.8
        );
        ribbon(builder, frame, twig, (t) => width * 0.62 * (1 - t * 0.85), {
          colour: ink,
          height: INK_HEIGHT
        });
      }
    }
    // Loose pencil hatching, a few parallel strokes like his.
    const cx = between(random, -1.2, 1.2);
    const cy = between(random, -1.2, 1.2);
    const lean = between(random, 0.6, 1.2);
    for (let i = 0; i < 9; i += 1) {
      const length = between(random, 0.25, 0.7);
      const x = cx + i * 0.085 + between(random, -0.02, 0.02);
      ribbon(
        builder,
        frame,
        [
          [x, cy],
          [x + Math.cos(lean) * length * 0.5, cy + Math.sin(lean) * length * 0.5],
          [x + Math.cos(lean + 0.1) * length, cy + Math.sin(lean + 0.1) * length]
        ],
        (t) => 0.013 * (1 - Math.abs(t - 0.4)),
        { colour: pencil, height: INK_HEIGHT }
      );
    }
    // Little worn holes, ringed by an open pencil loop.
    const holes = 1 + Math.floor(random() * 3);
    const hx = between(random, -1.6, 1.6);
    const hy = between(random, -1.6, 1.6);
    for (let hole = 0; hole < holes; hole += 1) {
      const ox = hx + between(random, -0.45, 0.45);
      const oy = hy + between(random, -0.45, 0.45);
      const size = between(random, 0.05, 0.13);
      const lean = random() * 3;
      const loop = (scale: number, sweep: number) =>
        Array.from({ length: 13 }, (_, i): Point => {
          const theta = lean + (i / 12) * Math.PI * 2 * sweep;
          return [ox + Math.cos(theta) * size * scale, oy + Math.sin(theta) * size * scale * 0.7];
        });
      ribbon(builder, frame, loop(0.5, 1), () => size * 0.78, { colour: hollow, height: INK_HEIGHT });
      ribbon(builder, frame, loop(1, 0.8), (t) => 0.026 * (0.4 + t), { colour: ink, height: INK_HEIGHT + 0.004 });
    }
  }
  return builder.build();
};

/** Thin lines of light that grow out of each hub, from the cover's planet. */
export const createVeinGeometry = (layout: PlanetLayout, palette: PlanetPalette) => {
  const random = createRandom(622);
  const builder = new GeometryBuilder();
  const colour = new Color(palette.core);
  for (const hub of layout.hubs) {
    const frame = tangentFrame(toVector(hub.direction), random() * 6.28);
    const count = 3 + Math.floor(random() * 2);
    for (let i = 0; i < count; i += 1) {
      const heading = ((i + between(random, -0.22, 0.22)) / count) * Math.PI * 2;
      const start: Point = [Math.cos(heading) * hub.radius, Math.sin(heading) * hub.radius];
      const length = between(random, 1.7, 3.6);
      const trunk = walk(random, start, heading, length, 0.42);
      ribbon(builder, frame, trunk, (t) => 0.05 * (1 - t * 0.75), {
        colour,
        height: 0.02,
        light: hub.light
      });
      for (let branch = 0; branch < 2; branch += 1) {
        const t = between(random, 0.35, 0.75);
        const at = trunk[Math.floor(t * (trunk.length - 1))];
        const twig = walk(
          random,
          at,
          heading + (branch ? 1 : -1) * between(random, 0.5, 0.9),
          between(random, 0.4, 0.9),
          0.4
        );
        ribbon(builder, frame, twig, (s) => 0.034 * (1 - s * 0.8), {
          colour,
          height: 0.02,
          light: hub.light,
          start: t
        });
      }
    }
  }
  return builder.build();
};

/** Ragged leaf-like moss patches, [longitude, latitude, size]. */
const MOSS_TABLE: ReadonlyArray<readonly [number, number, number]> = [
  [27, 12, 0.72],
  [66, -10, 0.6],
  [70, 33, 0.95],
  [114, 9, 0.5],
  [155, 34, 0.85],
  [170, -8, 0.62],
  [203, 31, 0.8],
  [240, 10, 0.66],
  [288, 36, 0.9],
  [296, -7, 0.52],
  [340, 11, 0.7],
  [352, -36, 0.95],
  [45, -37, 0.8],
  [101, -34, 0.95],
  [178, -38, 0.8],
  [228, -36, 0.9],
  [310, -39, 0.85],
  [20, 78, 0.9],
  [190, -76, 0.9]
];

export const createMossGeometry = (palette: PlanetPalette) => {
  const random = createRandom(138);
  const builder = new GeometryBuilder();
  const light = new Color(palette.moss);
  const deep = new Color(palette.mossDeep);
  const ink = new Color(palette.ink);
  for (const [longitude, latitude, size] of MOSS_TABLE) {
    const frame = tangentFrame(toVector(directionFrom(longitude, latitude)), random() * 6.28);
    const lobes = 5 + Math.floor(random() * 3);
    const phase = random() * 6.28;
    const segments = 54;
    // Uneven lobes with a nibbled edge: a patch, not a flower.
    const second = random() * 6.28;
    const radii = Array.from({ length: segments }, (_, i) => {
      const theta = (i / segments) * Math.PI * 2;
      const lobe = Math.abs(Math.sin((theta * lobes) / 2 + phase + 0.5 * Math.sin(theta + second)));
      const drift_ = 0.2 * Math.sin(theta + second) + 0.16 * Math.sin(theta * 2 + phase);
      const nibble = random() < 0.3 ? -between(random, 0.05, 0.16) : 0;
      return size * (0.62 + 0.2 * Math.sqrt(lobe) + drift_ + nibble + between(random, -0.05, 0.05));
    });
    const at = (i: number, scale: number): Point => {
      const theta = (i / segments) * Math.PI * 2;
      const radius = radii[i % segments] * scale;
      return [Math.cos(theta) * radius, Math.sin(theta) * radius * 0.82];
    };
    const layer = (scale: number, height: number, inner: Color, outer: Color, grow: number) => {
      const centre = builder.vertex({
        position: wrap(frame, 0, 0, height),
        normal: frame.up,
        colour: inner,
        mark: [0, 0]
      });
      const first = builder.count;
      for (let i = 0; i <= segments; i += 1) {
        const [x, y] = at(i, scale);
        const length = Math.hypot(x, y) || 1;
        const px = x + (x / length) * grow;
        const py = y + (y / length) * grow;
        builder.vertex({
          position: wrap(frame, px, py, height),
          normal: frame.up.clone().addScaledVector(frame.east, x * 0.5).addScaledVector(frame.north, y * 0.5).normalize(),
          colour: outer,
          mark: [px, py]
        });
      }
      for (let i = 0; i < segments; i += 1) builder.triangle(centre, first + i, first + i + 1);
    };
    layer(1, 0.022, ink, ink, 0.035);
    layer(1, 0.032, light, light, 0);
    layer(0.6, 0.042, deep, light, 0);
  }
  return builder.build();
};

export const createBandageGeometry = () => {
  const builder = new GeometryBuilder();
  const white = new Color('#ffffff');
  for (const spot of PLASTER_SPOTS) {
    const frame = tangentFrame(toVector(directionFrom(spot.longitude, spot.latitude)), spot.turn);
    const length = PLASTER.length * spot.size;
    const width = PLASTER.width * spot.size;
    [0.78, -0.72].forEach((turn, strip) => {
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      const rows = 15;
      const columns = 6;
      const first = builder.count;
      for (let row = 0; row < rows; row += 1) {
        for (let column = 0; column < columns; column += 1) {
          const u = row / (rows - 1);
          const v = column / (columns - 1);
          const x = (u - 0.5) * length;
          const y = (v - 0.5) * width;
          const bulge = Math.exp(-x * x * 3) * 0.035;
          builder.vertex({
            position: wrap(frame, x * cos - y * sin, x * sin + y * cos, 0.05 + strip * 0.05 + bulge),
            normal: frame.up,
            colour: white,
            mark: [u, v]
          });
        }
      }
      builder.grid(first, rows, columns);
    });
  }
  return builder.build();
};

export const createBandageTexture = (palette: PlanetPalette) => {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas unavailable');
  const random = createRandom(19);
  const shape = (inset: number) => {
    context.beginPath();
    roundedBox(context, inset, inset, 768 - inset * 2, 256 - inset * 2, 112 - inset);
  };
  shape(10);
  context.fillStyle = palette.bandage;
  context.fill();
  context.save();
  context.clip();
  context.strokeStyle = 'rgba(170,104,84,0.22)';
  context.lineWidth = 4;
  for (let i = 0; i < 90; i += 1) {
    const x = random() * 860 - 60;
    const y = random() * 256;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + between(random, 30, 90), y - between(random, 14, 40));
    context.stroke();
  }
  context.fillStyle = 'rgba(243,222,199,0.95)';
  context.fillRect(270, 0, 228, 256);
  context.strokeStyle = 'rgba(74,58,58,0.75)';
  context.lineWidth = 7;
  for (const x of [270, 498]) {
    context.beginPath();
    context.moveTo(x, 0);
    context.quadraticCurveTo(x + 7, 128, x - 3, 256);
    context.stroke();
  }
  context.restore();
  context.fillStyle = 'rgba(92,66,62,0.85)';
  for (const x of [84, 142, 200, 568, 626, 684]) {
    for (const y of [92, 164]) {
      context.beginPath();
      context.arc(x + between(random, -4, 4), y + between(random, -4, 4), 8, 0, Math.PI * 2);
      context.fill();
    }
  }
  shape(10);
  context.strokeStyle = palette.ink;
  context.lineWidth = 15;
  context.stroke();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};
