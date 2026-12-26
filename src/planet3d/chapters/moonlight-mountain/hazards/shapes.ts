import { Color, Vector3, type BufferGeometry } from 'three';
import { between, createRandom, type Random } from '../../../core/random';
import { GeometryBuilder } from '../../../render/GeometryBuilder';
import { addShard } from '../crystals';
import { palette } from '../skin';

/**
 * The drawings of what stands on the path. Danger in this world is one thing
 * only: needles, dark at the foot and ice-white at the point. Everything safe
 * is flat and broad. So the shape tells it, before any colour does.
 *
 * Each drawing is one unit of the world to one unit here; `y` is away from the
 * ground, `x` along the path, `z` towards the camera.
 */
export const ICE = 0;
export const GROUND = 1;
export const STEM = 2;
export const PANE = 3;
export const SLAB = 4;

/** Drawn at most this tall when low, and never lower than this when high. */
export const LOW_TALLEST = 1.1;
export const HIGH_LOWEST = 2.24;
/** Where what hangs is held, and where its stem is rooted: across the path. */
export const HANG_FROM = 4.7;
const ROOT = -2.15;

const foot = new Color('#0b1b2b');
const middle = new Color('#4f86a6');
const point = new Color('#f4fbff');
const stemTone = new Color('#242b48');

/** One needle of ice, cut in a few long facets. */
const addNeedle = (builder: GeometryBuilder, random: Random, base: Vector3, tip: Vector3, radius: number, hang = 0) => {
  const axis = tip.clone().sub(base);
  const length = axis.length();
  axis.normalize();
  const side = new Vector3(0, 0, 1).cross(axis);
  if (side.lengthSq() < 0.01) side.set(1, 0, 0);
  side.normalize();
  const other = axis.clone().cross(side);
  const sides = 5;
  const turn = random() * 6.28;
  const rows = [0, 0.36, 0.7].map((t, row) =>
    Array.from({ length: sides }, (_, i) => {
      const theta = turn + (i / sides) * Math.PI * 2 + row * 0.12;
      const reach = radius * [0.86, 1, 0.52][row] * between(random, 0.9, 1.12);
      return base.clone().addScaledVector(axis, t * length).addScaledVector(side, Math.cos(theta) * reach).addScaledVector(other, Math.sin(theta) * reach);
    })
  );
  const shares = [0, 0.36, 0.7, 1];
  const tones = [foot, foot.clone().lerp(middle, 0.34), middle.clone().lerp(point, 0.72), point];
  const triangle = (corners: ReadonlyArray<readonly [Vector3, number]>) => {
    const normal = corners[1][0].clone().sub(corners[0][0]).cross(corners[2][0].clone().sub(corners[0][0])).normalize();
    const ids = corners.map(([p, row]) =>
      builder.vertex({
        position: p, normal, colour: tones[row], mark: [p.x + p.z, p.y * 0.8], light: [turn, ICE], along: shares[row], sway: hang,
        hull: p.clone().sub(base).addScaledVector(axis, -p.clone().sub(base).dot(axis)).normalize().multiplyScalar(row === 3 ? 0 : 1).addScaledVector(axis, row === 3 ? 1.6 : 0.15)
      })
    );
    builder.triangle(ids[0], ids[1], ids[2]);
  };
  for (let row = 0; row < 3; row += 1) {
    for (let i = 0; i < sides; i += 1) {
      const j = (i + 1) % sides;
      if (row === 2) {
        triangle([[rows[2][i], 2], [rows[2][j], 2], [tip, 3]]);
        continue;
      }
      triangle([[rows[row][i], row], [rows[row][j], row], [rows[row + 1][i], row + 1]]);
      triangle([[rows[row][j], row], [rows[row + 1][j], row + 1], [rows[row + 1][i], row + 1]]);
    }
  }
};

/** The ground it broke through: a dark star of cracks with a cold rim. */
const addBreak = (builder: GeometryBuilder, random: Random, reach: number, deep: number) => {
  const up = new Vector3(0, 1, 0);
  const add = (x: number, z: number, along: number) =>
    // Follows the curve of the ball.
    builder.vertex({ position: new Vector3(x, 0.035 - (x * x + z * z) / 20, z), normal: up, colour: foot, mark: [x, z], light: [0, GROUND], along });
  const heart = add(0, 0, 0);
  const points = 18;
  const rings = [0.7, 1].map((share) =>
    Array.from({ length: points }, (_, i) => {
      const theta = (i / points) * Math.PI * 2;
      const ragged = share * (i % 2 ? between(random, 1, 1.35) : between(random, 0.62, 0.78));
      return add(Math.cos(theta) * reach * ragged, Math.sin(theta) * deep * ragged, share);
    })
  );
  for (let i = 0; i < points; i += 1) {
    const j = (i + 1) % points;
    builder.triangle(heart, rings[0][j], rings[0][i]);
    builder.triangle(rings[0][i], rings[0][j], rings[1][i]);
    builder.triangle(rings[0][j], rings[1][j], rings[1][i]);
  }
};

/** Needles from a list of [x, z, height, thickness, lean]. */
const addNeedles = (builder: GeometryBuilder, random: Random, plan: ReadonlyArray<readonly [number, number, number, number, number]>) => {
  for (const [x, z, tall, radius, lean] of plan) {
    addNeedle(builder, random, new Vector3(x, -0.12, z), new Vector3(x + Math.sin(lean) * tall, Math.cos(lean) * tall, z + between(random, -0.05, 0.05)), radius);
  }
};

/** Low and narrow: a fan of needles around one tall one. */
export const createFan = (): BufferGeometry => {
  const random = createRandom(404);
  const builder = new GeometryBuilder();
  addBreak(builder, random, 0.62, 0.55);
  addNeedles(builder, random, [
    [0, 0.02, LOW_TALLEST, 0.15, 0.02], [-0.17, 0.08, 0.86, 0.125, -0.3], [0.18, 0.06, 0.9, 0.125, 0.28], [-0.3, 0, 0.6, 0.105, -0.66],
    [0.32, -0.02, 0.62, 0.105, 0.68], [-0.1, -0.24, 0.72, 0.11, -0.12], [0.13, -0.22, 0.66, 0.11, 0.16], [-0.06, 0.28, 0.44, 0.09, -0.24], [0.16, 0.28, 0.36, 0.08, 0.4]
  ]);
  return builder.build();
};

/** Low and wide: a saw of needles, lower and longer than the fan. */
export const createSaw = (): BufferGeometry => {
  const random = createRandom(818);
  const builder = new GeometryBuilder();
  addBreak(builder, random, 0.98, 0.6);
  addNeedles(builder, random, [
    [-0.66, 0, 0.62, 0.13, -0.42], [-0.42, 0.06, 0.8, 0.135, -0.2], [-0.15, 0, 0.94, 0.14, -0.06], [0.14, 0.03, 0.9, 0.14, 0.08],
    [0.42, 0.02, 0.82, 0.135, 0.22], [0.67, 0, 0.6, 0.125, 0.46], [-0.3, -0.26, 0.6, 0.11, -0.1], [0.28, -0.26, 0.62, 0.11, 0.12],
    [-0.54, 0.24, 0.4, 0.09, -0.3], [-0.02, 0.27, 0.46, 0.095, 0], [0.5, 0.24, 0.42, 0.09, 0.32]
  ]);
  return builder.build();
};

/** A dark crystal, rooted beyond the path, that bends over it. */
const addStem = (builder: GeometryBuilder, random: Random) => {
  const joints: Array<[Vector3, number]> = [
    [new Vector3(0, -0.4, ROOT - 0.15), 0.34], [new Vector3(0.05, 1.7, ROOT), 0.27], [new Vector3(-0.02, 3.3, ROOT + 0.4), 0.22],
    [new Vector3(0.02, 4.5, ROOT + 1.15), 0.18], [new Vector3(0, HANG_FROM + 0.16, 0.1), 0.13]
  ];
  const sides = 6;
  const across = new Vector3(1, 0, 0);
  const rows = joints.map(([at, radius], row) => {
    const before = joints[Math.max(0, row - 1)][0];
    const after = joints[Math.min(joints.length - 1, row + 1)][0];
    const out = after.clone().sub(before).normalize().cross(across).normalize();
    return Array.from({ length: sides }, (_, i) => {
      const theta = (i / sides) * Math.PI * 2 + 0.3;
      const reach = radius * between(random, 0.86, 1.14);
      return { p: at.clone().addScaledVector(across, Math.cos(theta) * reach).addScaledVector(out, Math.sin(theta) * reach), at };
    });
  });
  for (let row = 0; row < rows.length - 1; row += 1) {
    for (let i = 0; i < sides; i += 1) {
      const j = (i + 1) % sides;
      const quad = [rows[row][i], rows[row][j], rows[row + 1][j], rows[row + 1][i]];
      const normal = quad[1].p.clone().sub(quad[0].p).cross(quad[3].p.clone().sub(quad[0].p)).normalize();
      const out = quad[0].p.clone().sub(quad[0].at);
      const inward = normal.dot(out) < 0;
      if (inward) normal.negate();
      const colour = stemTone.clone().multiplyScalar(between(random, 0.85, 1.35));
      const ids = quad.map(({ p, at }) =>
        builder.vertex({ position: p, normal, hull: p.clone().sub(at).normalize(), colour, mark: [p.x + p.z, p.y], light: [0, STEM], along: p.y / 5 })
      );
      if (inward) ids.reverse();
      builder.triangle(ids[0], ids[1], ids[2]);
      builder.triangle(ids[0], ids[2], ids[3]);
    }
  }
  // Two short crystals at its root, so it grows out of something.
  for (const [x, lean, tall] of [[-0.4, -0.5, 1.5], [0.42, 0.42, 1.15]] as const) {
    addNeedle(builder, random, new Vector3(x * 0.6, -0.3, ROOT), new Vector3(x + Math.sin(lean) * tall, Math.cos(lean) * tall, ROOT), 0.24);
  }
};

/** High: the mirror of the 2D world, broken to a point, with needles around it. */
export const createHangingMirror = (): BufferGeometry => {
  const random = createRandom(222);
  const builder = new GeometryBuilder();
  addStem(builder, random);
  const first = builder.count;
  addShard(builder, random, {
    foot: new Vector3(0, HANG_FROM, 0.05), up: new Vector3(0, -1, 0), face: new Vector3(-0.72, 0, 0.7), lean: 0, height: HANG_FROM - HIGH_LOWEST, width: 0.92, tip: 0.08, light: 0
  });
  const last = builder.count;
  for (const [x, z, tall, radius] of [[-0.44, 0.1, 1.5, 0.13], [0.42, 0.06, 1.7, 0.14], [-0.68, -0.05, 0.95, 0.11], [0.7, -0.05, 1.05, 0.11], [0.12, 0.36, 1.2, 0.11], [-0.1, -0.36, 1.35, 0.12]] as const) {
    addNeedle(builder, random, new Vector3(x * 0.72, HANG_FROM + 0.1, z), new Vector3(x, HANG_FROM - tall, z), radius, 1);
  }
  const geometry = builder.build();
  const { aLight, aSway, color, aAlong } = geometry.attributes;
  for (let i = first; i < last; i += 1) {
    aLight.setY(i, PANE);
    aSway.setX(i, 1);
    // White at its point, like every danger here.
    const t = Math.min(1, Math.max(0, (aAlong.getX(i) - 0.55) / 0.4));
    color.setXYZ(i, color.getX(i) + (1 - color.getX(i)) * t, color.getY(i) + (1 - color.getY(i)) * t, color.getZ(i) + (1 - color.getZ(i)) * t);
  }
  return geometry;
};

/** High: the crown of the 2D world, a ring of needles that point down. */
export const createHangingCrown = (): BufferGeometry => {
  const random = createRandom(111);
  const builder = new GeometryBuilder();
  addStem(builder, random);
  const needles = 9;
  for (let i = 0; i < needles; i += 1) {
    const theta = (i / needles) * Math.PI * 2 + 0.2;
    const [x, z] = [Math.cos(theta), Math.sin(theta)];
    const tall = i % 3 === 0 ? 2.1 : i % 3 === 1 ? 1.45 : 1.75;
    addNeedle(builder, random, new Vector3(x * 0.34, HANG_FROM + 0.05, z * 0.3), new Vector3(x * 0.82, HANG_FROM + 0.05 - tall, z * 0.6), 0.135, 1);
  }
  addNeedle(builder, random, new Vector3(0, HANG_FROM + 0.2, 0), new Vector3(0, HIGH_LOWEST, 0), 0.19, 1);
  return builder.build();
};

/** Safe: a flat slab of ice, bright on top, on two crossed crystals. Its top is at 0. */
export const createSlab = (): BufferGeometry => {
  const random = createRandom(36);
  const builder = new GeometryBuilder();
  const top = new Color('#d8eff1');
  const lip = new Color('#b9e2dc');
  // Seen from the path while the ledge is still over the curve: never a black hole.
  const under = new Color('#7397a3');
  const outline: Array<[number, number]> = [[-0.5, -0.5], [-0.12, -0.6], [0.5, -0.52], [0.5, 0.42], [0.2, 0.6], [-0.5, 0.5]];
  const thick = 0.17;
  const face = (points: Vector3[], colour: Color, along: number) => {
    const normal = points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0])).normalize();
    const ids = points.map((p) =>
      builder.vertex({ position: p, normal, colour, mark: [p.x, p.z + p.y], light: [0, SLAB], along, hull: new Vector3(p.x * 2, p.y + thick / 2 > 0 ? 0.5 : -0.5, p.z * 2).normalize() })
    );
    for (let i = 1; i < ids.length - 1; i += 1) builder.triangle(ids[0], ids[i], ids[i + 1]);
  };
  face([...outline].reverse().map(([x, z]) => new Vector3(x, 0, z)), top, 1);
  outline.forEach(([x, z], i) => {
    const [x2, z2] = outline[(i + 1) % outline.length];
    face([new Vector3(x, 0, z), new Vector3(x2, 0, z2), new Vector3(x2 * 0.94, -thick, z2 * 0.88), new Vector3(x * 0.94, -thick, z * 0.88)], lip, 0.6);
  });
  face(outline.map(([x, z]) => new Vector3(x * 0.94, -thick, z * 0.88)), under, 0);
  const first = builder.count;
  const face3 = new Vector3(-0.7, 0, 0.7);
  for (const [x, z, lean] of [[-0.2, 0.24, 0.34], [0.22, 0.1, -0.3]] as const) {
    addShard(builder, random, { foot: new Vector3(x, -0.1, z), up: new Vector3(0, -1, 0), face: face3, lean, height: 1.25, width: 0.26, tip: 0.2, light: 0, blunt: true });
  }
  const geometry = builder.build();
  const { aLight, aAlong, aSway } = geometry.attributes;
  for (let i = first; i < builder.count; i += 1) {
    aLight.setY(i, PANE);
    aAlong.setX(i, 0);
    aSway.setX(i, 0);
  }
  return geometry;
};
