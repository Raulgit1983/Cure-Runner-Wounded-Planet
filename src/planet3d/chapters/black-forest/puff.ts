import { CatmullRomCurve3, Color, Vector3 } from 'three';
import type { Point, ToyBuilder } from '../../render/toy';

/**
 * Turns an outline of Mateo's sheet into a soft volume: the silhouette is his,
 * line for line, and the middle swells towards us like pressed foam.
 */
export interface Puff {
  outline: readonly Point[];
  /** How far the middle stands out, in front and behind. */
  depth: number;
  back?: number;
  /** Points round the outline and rings from the edge to the middle. */
  around: number;
  rings: number;
  at: Vector3;
  paint: (x: number, y: number, swell: number) => Color;
}

/** Points of the sheet (pixels, y down) as units around a centre. */
export const fromSheet = (points: readonly Point[], [cx, cy]: Point, pixels: number): Point[] =>
  points.map(([x, y]) => [(x - cx) / pixels, (cy - y) / pixels]);

/** How high the front of a puff stands over x, y (from its centre); below 0 outside the outline. */
export const puffFront = (outline: readonly Point[], depth: number, x: number, y: number) => {
  let edge = Infinity;
  outline.forEach(([ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length];
    // Where the ray from the centre through x, y crosses this side.
    const det = x * (by - ay) - y * (bx - ax);
    if (Math.abs(det) < 1e-9) return;
    const reach = (ax * (by - ay) - ay * (bx - ax)) / det;
    const along = (ax * y - ay * x) / det;
    if (reach > 0 && along >= 0 && along <= 1) edge = Math.min(edge, reach);
  });
  const share = 1 / edge;
  return share < 1 ? depth * (1 - share ** 2.7) ** (1 / 2.1) : -1;
};

export const addPuff = (builder: ToyBuilder, { outline, depth, back = depth * 0.8, around, rings, at, paint }: Puff) => {
  const curve = new CatmullRomCurve3(outline.map(([x, y]) => new Vector3(x, y, 0)), true, 'centripetal');
  const edge = curve.getSpacedPoints(around).slice(0, around);
  // Counter-clockwise seen from the front, whichever way it was traced.
  const area = edge.reduce((sum, p, i) => sum + p.x * edge[(i + 1) % around].y - edge[(i + 1) % around].x * p.y, 0);
  if (area < 0) edge.reverse();

  const points: Vector3[] = [];
  const colours: Color[] = [];
  const put = (p: Vector3, share: number, side: number) => {
    const swell = (1 - share ** 2.7) ** (1 / 2.1);
    points.push(new Vector3(p.x * share, p.y * share, side * swell * (side > 0 ? depth : back)));
    colours.push(paint(p.x * share, p.y * share, side > 0 ? swell : -swell));
    return points.length - 1;
  };
  const shares = Array.from({ length: rings }, (_, i) => 1 - (i / rings) ** 1.35);
  const loops = [
    ...[0.45, 0.86].map((share) => edge.map((p) => put(p, share, -1))),
    ...shares.map((share) => edge.map((p) => put(p, share, 1)))
  ];
  const front = put(new Vector3(), 0, 1);
  const behind = put(new Vector3(), 0, -1);
  const faces: Array<[number, number, number]> = [];
  for (let i = 0; i < around; i += 1) {
    const j = (i + 1) % around;
    for (let r = 0; r < loops.length - 1; r += 1) {
      faces.push([loops[r][i], loops[r][j], loops[r + 1][i]], [loops[r][j], loops[r + 1][j], loops[r + 1][i]]);
    }
    faces.push([loops[loops.length - 1][i], loops[loops.length - 1][j], front], [loops[0][j], loops[0][i], behind]);
  }
  const normals = points.map(() => new Vector3());
  const face = new Vector3();
  const side = new Vector3();
  for (const [a, b, c] of faces) {
    face.subVectors(points[b], points[a]).cross(side.subVectors(points[c], points[a]));
    for (const id of [a, b, c]) normals[id].add(face);
  }
  const ids = points.map((p, i) => builder.vertex(p.clone().add(at), normals[i].normalize(), colours[i], [p.x, p.y]));
  for (const [a, b, c] of faces) builder.triangle(ids[a], ids[b], ids[c]);
};
