import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2, Vector3 } from 'three';

/**
 * The parts every written symbol is made of. Coordinates are in head widths
 * with the origin at the centre of the head: that point sits on the beat.
 */
export const HEAD = 0.46;
export const STEM = { left: 0.32, right: 0.49, foot: 0.1, top: 2.4 };
export const BEAM = { thick: 0.26, next: 0.42, slope: 0.18, shortest: [2.1, 2.5] };
const DEPTH = 0.16;

type Point = readonly [number, number];

const ellipse = (rx: number, ry: number, tilt: number, wobble = 0): Point[] =>
  Array.from({ length: 22 }, (_, i) => {
    const theta = (i / 22) * Math.PI * 2;
    const reach = 1 + wobble * Math.sin(theta * 3 + 0.4);
    const x = Math.cos(theta) * rx * reach;
    const y = Math.sin(theta) * ry * reach;
    return [x * Math.cos(tilt) - y * Math.sin(tilt), x * Math.sin(tilt) + y * Math.cos(tilt)];
  });

/** Cuts an outline, with an optional hole, out of something thick. */
const cut = (outline: readonly Point[], hole: readonly Point[] = []) => {
  const positions: number[] = [];
  const normals: number[] = [];
  const hulls: number[] = [];
  const indices: number[] = [];
  const push = (p: Vector2, z: number, n: Vector3, h: Vector3) => {
    positions.push(p.x * HEAD, p.y * HEAD, z * HEAD);
    normals.push(...n.toArray());
    hulls.push(...h.toArray());
    return positions.length / 3 - 1;
  };
  const contours = [outline, hole].filter((ring) => ring.length).map((ring, index) => {
    const points = ring.map(([x, y]) => new Vector2(x, y));
    // Outer edge one way round, hole the other: outward always points to air.
    if (ShapeUtils.isClockWise(points) === (index === 0)) points.reverse();
    return points;
  });
  const outward = contours.map((points) =>
    points.map((_, i) => {
      const before = points[(i + points.length - 1) % points.length];
      const after = points[(i + 1) % points.length];
      return new Vector2(after.y - before.y, before.x - after.x).normalize();
    })
  );
  const faces = ShapeUtils.triangulateShape(contours[0], contours.slice(1));
  for (const face of [1, -1]) {
    const ids = contours.flatMap((points, ring) =>
      points.map((p, i) => {
        const o = outward[ring][i];
        return push(p, face * DEPTH, new Vector3(o.x * 0.55, o.y * 0.55, face).normalize(), new Vector3(o.x, o.y, face * 0.7).normalize());
      })
    );
    for (const [a, b, c] of faces) {
      if (face > 0) indices.push(ids[a], ids[b], ids[c]);
      else indices.push(ids[a], ids[c], ids[b]);
    }
  }
  contours.forEach((points, ring) => {
    const rim = points.map((p, i) => {
      const o = outward[ring][i];
      const n = new Vector3(o.x, o.y, 0);
      return [1, -1].map((face) => push(p, face * DEPTH, n, new Vector3(o.x, o.y, face * 0.7).normalize()));
    });
    for (let i = 0; i < points.length; i += 1) {
      const [a, b] = rim[i];
      const [c, d] = rim[(i + 1) % points.length];
      indices.push(a, b, c, b, d, c);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geometry.setAttribute('aHull', new BufferAttribute(new Float32Array(hulls), 3));
  geometry.setIndex(indices);
  return geometry;
};

export type PartId = 'headFull' | 'headOpen' | 'headWhole' | 'bar' | 'flag' | 'rest';

const FLAG: Point[] = [
  [0.33, 2.4], [0.48, 2.42], [0.6, 2.1], [0.92, 1.8], [1.04, 1.42], [0.94, 1.1], [0.88, 1.38], [0.7, 1.64], [0.44, 1.8]
];
const REST: Point[] = [
  [-0.28, 1.15], [-0.16, 1.15], [0.34, 0.5], [0.3, 0.38], [0.13, 0.16], [0.11, 0], [0.22, -0.22], [0.46, -0.52],
  [0.4, -0.6], [0.2, -0.52], [0.02, -0.56], [-0.07, -0.72], [-0.02, -0.9], [0.12, -1.1], [0.05, -1.17], [-0.27, -0.93],
  [-0.38, -0.66], [-0.28, -0.4], [-0.04, -0.28], [-0.3, 0.1], [-0.35, 0.24], [-0.28, 0.38], [-0.05, 0.64], [-0.05, 0.76],
  [-0.3, 1.06]
];

export const partGeometry: Record<PartId, () => BufferGeometry> = {
  headFull: () => cut(ellipse(0.5, 0.35, 0.36, 0.045)),
  headOpen: () => cut(ellipse(0.5, 0.35, 0.36, 0.045), ellipse(0.39, 0.19, 0.6)),
  headWhole: () => cut(ellipse(0.62, 0.37, 0), ellipse(0.3, 0.2, 2.15)),
  /** One by one from its lower left corner: stems and beams, stretched. */
  bar: () => cut([[0, 0], [1, 0], [1, 1], [0, 1]]),
  flag: () => cut(FLAG),
  rest: () => cut(REST)
};
