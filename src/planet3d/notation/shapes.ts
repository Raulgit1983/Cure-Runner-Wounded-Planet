import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2, Vector3 } from 'three';
import { FLAG, headRing, REST, type HeadShape, type Point } from './engrave';

/**
 * The parts every symbol on the path is put together from, cut out of something
 * thick. Outlines come from `engrave.ts`; one unit is the width of a head.
 */
export type PartId = 'headFull' | 'headOpen' | 'headWhole' | 'bar' | 'flag' | 'rest';

/** Half the thickness of a cut-out. */
const DEPTH = 0.16;

/** Vertices with their normal and the direction the ink around them grows in. */
const collect = () => {
  const positions: number[] = [];
  const hulls: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  return {
    indices,
    push(x: number, y: number, z: number, normal: Vector3, hull: Vector3) {
      positions.push(x, y, z);
      normals.push(normal.x, normal.y, normal.z);
      hulls.push(hull.x, hull.y, hull.z);
      return positions.length / 3 - 1;
    },
    /** `low` to `high`: heights between which the gold goes from amber to bright. */
    build(low: number, high: number) {
      const geometry = new BufferGeometry();
      const rise = normals.flatMap((_, i) => (i % 3 ? [] : [(positions[i + 1] + positions[i] * 0.4 - low) / (high - low)]));
      geometry.setAttribute('aRise', new BufferAttribute(new Float32Array(rise), 1));
      geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
      geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
      geometry.setAttribute('aHull', new BufferAttribute(new Float32Array(hulls), 3));
      geometry.setIndex(indices);
      return geometry;
    }
  };
};

/**
 * A note head: a pressed pebble, flat behind and rounded towards the runner, so
 * light rolls over it. With a hole it becomes a rounded ring.
 */
const pebble = (shape: HeadShape, points = 22) => {
  const out = collect();
  const edge = headRing(shape, 'edge', points, 0.03);
  // Seen from the side the thickness covers part of the hole, so it is cut wider.
  const hole = headRing(shape, 'hole', points).map(([x, y]): Point => [x * (shape === 'whole' ? 1.2 : 1), y * 1.06]);
  const open = hole.length > 0;
  /** From the back of the outer edge, over the front, to the middle or the hole. */
  const profile: ReadonlyArray<{ in: number; z: number; side: number; front: number; hull: Point }> = open
    ? [
        { in: 0, z: -DEPTH, side: 1, front: 0, hull: [1, -1] },
        { in: 0, z: DEPTH * 0.45, side: 1, front: 0.6, hull: [1, 1] },
        { in: 0.5, z: DEPTH * 1.05, side: 0, front: 1, hull: [0, 1] },
        { in: 1, z: DEPTH * 0.45, side: -1, front: 0.6, hull: [-1, 1] },
        { in: 1, z: -DEPTH, side: -1, front: 0, hull: [-1, -1] },
        { in: 0, z: -DEPTH, side: 0, front: -1, hull: [1, -1] }
      ]
    : [
        { in: 0, z: -DEPTH, side: 1, front: 0, hull: [1, -1] },
        { in: 0, z: DEPTH * 0.4, side: 1, front: 0.7, hull: [1, 1] },
        { in: 0.36, z: DEPTH, side: 0.45, front: 1, hull: [0, 1] },
        { in: 1, z: DEPTH * 1.2, side: 0, front: 1, hull: [0, 1] }
      ];
  const rings = profile.map(({ in: inwards, z, side, front, hull }) =>
    edge.map(([x, y], i) => {
      const [toX, toY] = open ? hole[i] : [0, 0];
      const away = Math.atan2(y, x);
      const sideways = new Vector3(Math.cos(away), Math.sin(away), 0);
      return out.push(
        x + (toX - x) * inwards,
        y + (toY - y) * inwards,
        z,
        sideways.clone().multiplyScalar(side).setZ(front).normalize(),
        sideways.clone().multiplyScalar(hull[0]).setZ(hull[1])
      );
    })
  );
  const next = (i: number) => (i + 1) % points;
  rings.slice(1).forEach((ring, k) => {
    const before = rings[k];
    for (let i = 0; i < points; i += 1) {
      const [a, b, c, d] = [before[i], before[next(i)], ring[i], ring[next(i)]];
      out.indices.push(a, b, c);
      // The last ring of a full head is a single point: one triangle is enough.
      if (open || k < rings.length - 2) out.indices.push(b, d, c);
    }
  });
  if (!open) {
    const back = new Vector3(0, 0, -1);
    const flat = edge.map(([x, y]) => out.push(x, y, -DEPTH, back, new Vector3(x, y, 0).normalize().setZ(-1)));
    for (let i = 1; i < points - 1; i += 1) out.indices.push(flat[0], flat[i + 1], flat[i]);
  }
  return out.build(-0.45, 0.5);
};

/** Any other outline, cut out straight, with the front edge a little worn. */
const cut = (outline: readonly Point[], low: number, high: number, worn = 0.5) => {
  const out = collect();
  const points = outline.map(([x, y]) => new Vector2(x, y));
  if (ShapeUtils.isClockWise(points)) points.reverse();
  const count = points.length;
  /** Out of the corner, long enough to keep the ink equally wide on both sides. */
  const outward = points.map((point, i) => {
    const edge = (from: Vector2, to: Vector2) => new Vector2(to.y - from.y, from.x - to.x).normalize();
    const before = edge(points[(i + count - 1) % count], point);
    const after = edge(point, points[(i + 1) % count]);
    const middle = before.clone().add(after);
    return middle.multiplyScalar(1 / Math.max(0.5, middle.lengthSq() / 2));
  });
  const faces = ShapeUtils.triangulateShape(points, []);
  for (const side of [1, -1]) {
    const ids = points.map((p, i) => {
      const o = outward[i];
      return out.push(p.x, p.y, side * DEPTH, new Vector3(o.x * worn, o.y * worn, side).normalize(), new Vector3(o.x, o.y, side));
    });
    for (const [a, b, c] of faces) {
      if (side > 0) out.indices.push(ids[a], ids[b], ids[c]);
      else out.indices.push(ids[a], ids[c], ids[b]);
    }
  }
  const rim = points.map((p, i) => {
    const o = outward[i];
    const normal = new Vector3(o.x, o.y, 0).normalize();
    return [1, -1].map((side) => out.push(p.x, p.y, side * DEPTH, normal, new Vector3(o.x, o.y, side)));
  });
  for (let i = 0; i < count; i += 1) {
    const [a, b] = rim[i];
    const [c, d] = rim[(i + 1) % count];
    out.indices.push(a, b, c, b, d, c);
  }
  return out.build(low, high);
};

export const partGeometry: Record<PartId, () => BufferGeometry> = {
  /** Around the whole planet there are fifty of these: a few corners fewer. */
  headFull: () => pebble('full', 18),
  headOpen: () => pebble('open'),
  headWhole: () => pebble('whole'),
  /** One by one from its lower left corner: stems and beams, stretched. */
  bar: () => cut([[0, 0], [1, 0], [1, 1], [0, 1]], -0.45, 0.5),
  flag: () => cut(FLAG, -3, 0.2),
  // Flat like paper: with worn edges its few triangles would show as facets.
  rest: () => cut(REST, -1.2, 1.2, 0)
};
