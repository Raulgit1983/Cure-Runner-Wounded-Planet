import { BufferAttribute, BufferGeometry, Color, Vector3, type Matrix4 } from 'three';

/**
 * Builds the "drawn toys" of the journey: pressed blocks, tapered horns and
 * flat cut-outs laid on them. Characters, creatures, Chomper and scenery all
 * come from here, so they look like one hand made them. Everything ends up in
 * one buffer: one draw for the colour, one for the ink around it.
 */
export type Point = readonly [number, number];
export type Paint = string | ((p: Vector3) => Color);

/** |x/a|^n + |y/b|^n + |z/c|^n = 1. `n` is personality: 2 = ball, 3 = pressed block. */
export interface Block {
  a: number;
  b: number;
  c: number;
  n: number;
  /** Same for the upper half, upwards only: less than `n` gives a round skull on a square jaw. */
  crown?: number;
}

export interface Loft {
  /** From the base to the tip. */
  path: readonly Vector3[];
  /** Half width and half depth at 0 (base) .. 1 (tip). */
  profile: (t: number) => Point;
  sides: number;
  paint: string | ((t: number, theta: number) => Color);
  /** Flat, cut faces: minerals. Without it: soft, alive. */
  cut?: boolean;
  /** Direction of the depth. Must not run along the path. */
  depth?: Vector3;
  /** Closes the base, for pieces whose foot can be seen. */
  cap?: boolean;
}

export const TOY_INK = '#1a0f12';

export const mixInk = (from: string, to: string, t: number) =>
  new Color(from).lerp(new Color(to), Math.min(1, Math.max(0, t)));

/** Points along a quadratic curve: horns, fins, claws. */
export const bow = (from: Vector3, over: Vector3, to: Vector3, count: number) =>
  Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    return from.clone().multiplyScalar((1 - t) ** 2).addScaledVector(over, 2 * t * (1 - t)).addScaledVector(to, t * t);
  });

/** Height of the block's front (+z) over x, y. */
export const frontOf = ({ a, b, c, n, crown = n }: Block, x: number, y: number) =>
  c * Math.max(0, 1 - Math.abs(x / a) ** n - Math.abs(y / b) ** (y > 0 ? crown : n)) ** (1 / n);

const outwardOf = ({ a, b, c, n, crown = n }: Block, p: Vector3) => {
  const slope = (v: number, r: number, power = n) => ((power / n) * Math.sign(v) * Math.abs(v / r) ** (power - 1)) / r;
  return new Vector3(slope(p.x, a), slope(p.y, b, p.y > 0 ? crown : n), slope(p.z, c)).normalize();
};

/** How much narrower than the plain block a round crown is at that height. */
const crownAt = ({ b, n, crown = n }: Block, y: number) => {
  if (y <= 0 || crown === n) return 1;
  const share = Math.min(1, y / b);
  const plain = 1 - share ** n;
  return (plain > 1e-6 ? (1 - share ** crown) / plain : crown / n) ** (1 / n);
};

const middleOf = (outline: readonly Point[]): Point => [
  outline.reduce((sum, [x]) => sum + x, 0) / outline.length,
  outline.reduce((sum, [, y]) => sum + y, 0) / outline.length
];

/** Above 0 for an outline drawn against the clock. */
const turnOf = (outline: readonly Point[]) =>
  outline.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = outline[(i + 1) % outline.length];
    return sum + x * nextY - nextX * y;
  }, 0);

/** The same outline, wider by `border` all round. */
const grow = (outline: readonly Point[], middle: Point, border: number) =>
  outline.map((point, i): Point => {
    const [beforeX, beforeY] = outline[(i + outline.length - 1) % outline.length];
    const [afterX, afterY] = outline[(i + 1) % outline.length];
    const length = Math.hypot(afterX - beforeX, afterY - beforeY) || 1;
    let out: Point = [(afterY - beforeY) / length, (beforeX - afterX) / length];
    if (out[0] * (point[0] - middle[0]) + out[1] * (point[1] - middle[1]) < 0) out = [-out[0], -out[1]];
    return [point[0] + out[0] * border, point[1] + out[1] * border];
  });

export class ToyBuilder {
  /** Pivot the next pieces hang from; see `createToyRig`. */
  bone = 0;
  /** Where that pivot sits: every piece is drawn in the body's own space and kept from here. */
  origin: Vector3 = new Vector3();
  /** Share of their own colour that the next pieces give off (times `uGlow`). */
  glow = 0;
  /** Lights of the world that the next pieces show, for `createToonMaterial`. */
  light: Point = [-1, -1];
  /** How much the wind moves the next pieces, for `createToonMaterial`. */
  sway = 0;
  /**
   * The next blocks and lofts belong to somebody who never turns more than some
   * 50 degrees from the lens: what could never be seen of them is not drawn.
   */
  facesLens = false;

  private readonly data = { position: [], normal: [], aHull: [], color: [], aMark: [], aLight: [], aBone: [], aGlow: [], aAlong: [], aSway: [] } as Record<string, number[]>;
  private readonly solid: number[] = [];
  /** Of the pieces that face the lens: what shows its colour, and what makes the ink around it. */
  private readonly front: number[] = [];
  private readonly rim: number[] = [];
  /** Cut-outs bring their own ink border, so they get no hull. */
  private readonly flat: number[] = [];

  /** What the graphics card draws, ink included. */
  get triangles() {
    return (this.solid.length * 2 + this.front.length + this.rim.length + this.flat.length) / 3;
  }

  vertex(position: Vector3, normal: Vector3, colour: Color, mark?: Point, hull = normal, along = 0) {
    const { data, origin } = this;
    const [u, v] =
      mark ??
      (Math.abs(normal.z) > 0.6 ? [position.x, position.y] : Math.abs(normal.y) > 0.6 ? [position.x, position.z] : [position.z, position.y]);
    data.position.push(position.x - origin.x, position.y - origin.y, position.z - origin.z);
    data.normal.push(normal.x, normal.y, normal.z);
    data.aHull.push(hull.x, hull.y, hull.z);
    data.color.push(colour.r, colour.g, colour.b);
    data.aMark.push(u, v);
    data.aLight.push(this.light[0], this.light[1]);
    data.aBone.push(this.bone);
    data.aGlow.push(this.glow);
    data.aAlong.push(along);
    data.aSway.push(this.sway);
    return data.position.length / 3 - 1;
  }

  triangle(a: number, b: number, c: number) {
    this.solid.push(a, b, c);
  }

  /** `slim`: the ink of a thin piece shows on every side of it. */
  private face(a: number, b: number, c: number, slim = false) {
    if (!this.facesLens) {
      this.solid.push(a, b, c);
      return;
    }
    const { normal } = this.data;
    const slopes = [normal[a * 3 + 2], normal[b * 3 + 2], normal[c * 3 + 2]];
    const hidden = Math.max(...slopes) < -0.8;
    if (!hidden) this.front.push(a, b, c);
    if (slim || (!hidden && Math.min(...slopes) < 0.8)) this.rim.push(a, b, c);
  }

  /** A pressed block: a cube of `cells` per side pushed onto its surface. 12 cells² triangles. */
  block(shape: Block, cells: number, paint: Paint, at = new Vector3(), turn?: Matrix4) {
    const { a, b, c, n } = shape;
    const spread = (t: number) => Math.tan((((t / cells) * 2 - 1) * Math.PI) / 4);
    for (const [i, j, k] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) {
      for (const side of [1, -1]) {
        const first = this.data.position.length / 3;
        for (let u = 0; u <= cells; u += 1) {
          for (let w = 0; w <= cells; w += 1) {
            const q = [0, 0, 0];
            q[i] = spread(u);
            q[j] = spread(w);
            q[k] = side;
            const reach = (Math.abs(q[0]) ** n + Math.abs(q[1]) ** n + Math.abs(q[2]) ** n) ** (-1 / n);
            const y = q[1] * reach * b;
            const narrow = crownAt(shape, y);
            const p = new Vector3(q[0] * reach * a * narrow, y, q[2] * reach * c * narrow);
            const normal = outwardOf(shape, p);
            const colour = colourAt(paint, p);
            // Seen from one side only, one hand can shade it all in one direction.
            const unfold = 1 + 0.4 * (1 - p.z / c);
            const mark: Point = this.facesLens ? [p.x * unfold, p.y * unfold] : [q[i] * 0.5, q[j] * 0.5];
            if (turn) {
              p.applyMatrix4(turn);
              normal.transformDirection(turn);
            }
            this.vertex(p.add(at), normal, colour, mark);
          }
        }
        for (let u = 0; u < cells; u += 1) {
          for (let w = 0; w < cells; w += 1) {
            const p = first + u * (cells + 1) + w;
            const q = p + cells + 1;
            if (side > 0) {
              this.face(p, q, p + 1);
              this.face(p + 1, q, q + 1);
            } else {
              this.face(p, p + 1, q);
              this.face(p + 1, q + 1, q);
            }
          }
        }
      }
    }
  }

  /** Rings along a path. The tip closes in one point, so its ink cannot split. */
  loft({ path, profile, sides, paint, cut = false, depth = new Vector3(0, 0, 1), cap = false }: Loft) {
    const last = path.length - 1;
    const closed = Math.max(...profile(1)) < 0.03;
    const tint = (t: number, theta: number) => (typeof paint === 'string' ? new Color(paint) : paint(t, theta));
    const rings = path.map((centre, i) => {
      const axis = path[Math.min(last, i + 1)].clone().sub(path[Math.max(0, i - 1)]).normalize();
      const across = depth.clone().cross(axis).normalize();
      const away = axis.clone().cross(across);
      const [w, d] = profile(i / last);
      const pointed = i === last && closed;
      return Array.from({ length: sides + 1 }, (_, k) => {
        const theta = (k / sides) * Math.PI * 2;
        const [cos, sin] = [Math.cos(theta), Math.sin(theta)];
        // A tip without any width has no slope of its own: it takes the round one.
        const [slopeX, slopeY] = w || d ? [cos * d, sin * w] : [cos, sin];
        const out = across.clone().multiplyScalar(slopeX).addScaledVector(away, slopeY).normalize();
        return {
          at: pointed ? centre : centre.clone().addScaledVector(across, cos * w).addScaledVector(away, sin * d),
          out,
          hull: pointed ? axis : out,
          theta
        };
      });
    });
    if (cut) {
      for (let i = 0; i < last; i += 1) {
        for (let k = 0; k < sides; k += 1) {
          const corners = [rings[i][k], rings[i][k + 1], rings[i + 1][k], rings[i + 1][k + 1]];
          const [p, q, r, s] = corners;
          const face = q.at.clone().sub(r.at).cross(p.at.clone().sub(s.at));
          if (face.lengthSq() < 1e-12) face.copy(p.out);
          face.normalize();
          if (face.dot(p.out) < 0) face.negate();
          const middle = (p.theta + q.theta) / 2;
          const ids = corners.map((corner, z) => {
            const t = (z < 2 ? i : i + 1) / last;
            return this.vertex(corner.at, face, tint(t, middle), undefined, corner.hull, t);
          });
          this.solid.push(ids[0], ids[1], ids[2], ids[1], ids[3], ids[2]);
        }
      }
    } else {
      const first = this.data.position.length / 3;
      rings.forEach((ring, i) =>
        ring.forEach(({ at, out, hull, theta }, k) => this.vertex(at, out, tint(i / last, theta), [k / sides, i / last], hull, i / last))
      );
      for (let i = 0; i < last; i += 1) {
        for (let k = 0; k < sides; k += 1) {
          const p = first + i * (sides + 1) + k;
          const q = p + sides + 1;
          this.face(p, p + 1, q, true);
          // At a closed tip the other half of the cell has no surface.
          if (i < last - 1 || !closed) this.face(p + 1, q + 1, q, true);
        }
      }
    }
    if (cap) {
      const down = path[0].clone().sub(path[1]).normalize();
      const centre = this.vertex(path[0], down, tint(0, 0));
      const rim = rings[0].map(({ at, hull, theta }) => this.vertex(at, down, tint(0, theta), undefined, hull));
      for (let k = 0; k < sides; k += 1) this.solid.push(centre, rim[k + 1], rim[k]);
    }
  }

  /**
   * A flat drawn shape laid on the front of a block and raised by `lift`, with
   * an ink border below it. Two pieces of a face need 0.008 between them.
   * Keep every point inside |x/a|^n + |y/b|^n < 0.92, or it falls off the rim.
   */
  patch(shape: Block, outline: readonly Point[], paint: Paint, lift = 0.03, border = 0.018) {
    const dense = outline.flatMap(([x, y], i) => {
      const [toX, toY] = outline[(i + 1) % outline.length];
      const parts = Math.max(1, Math.ceil(Math.hypot(toX - x, toY - y) / 0.13));
      return Array.from({ length: parts }, (_, j): Point => [x + ((toX - x) * j) / parts, y + ((toY - y) * j) / parts]);
    });
    const middle = middleOf(outline);
    if (border > 0) this.lay(shape, grow(dense, middle, border), middle, TOY_INK, Math.max(lift - 0.01, lift * 0.5));
    this.lay(shape, dense, middle, paint, lift);
  }

  /**
   * The same as `patch` for a third to a half of its triangles, so that a drawn
   * shape can afford to be round: the points are used as they come, the ink
   * below is only a rim and the colour has no wall of its own. `rings` 1 is
   * enough up to 0.15 from the middle; wider shapes would sink into the body.
   */
  sticker(shape: Block, outline: readonly Point[], paint: Paint, { lift = 0.03, border = 0.018, rings = 1, middle = middleOf(outline) }: { lift?: number; border?: number; rings?: number; middle?: Point } = {}) {
    if (border > 0) this.band(shape, outline, middle, border, Math.max(lift - 0.01, lift * 0.5));
    this.lay(shape, outline, middle, paint, lift, rings, border === 0);
  }

  /** A point on the skin of a block, raised by `raise`. */
  private above(shape: Block, x: number, y: number, raise: number, paint: Paint) {
    const p = new Vector3(x, y, frontOf(shape, x, y));
    const normal = outwardOf(shape, p);
    const colour = colourAt(paint, p);
    return this.vertex(p.addScaledVector(normal, raise), normal, colour);
  }

  /** The ink around a cut-out: its wall and the edge that shows, nothing below the colour. */
  private band(shape: Block, outline: readonly Point[], middle: Point, border: number, lift: number) {
    const outer = grow(outline, middle, border);
    const rows = [outer.map(([x, y]) => this.above(shape, x, y, -0.01, TOY_INK)), ...[outer, grow(outline, middle, -border * 0.6)].map((edge) => edge.map(([x, y]) => this.above(shape, x, y, lift, TOY_INK)))];
    const against = turnOf(outline) < 0;
    for (let row = 0; row < 2; row += 1) {
      for (let i = 0; i < outline.length; i += 1) {
        const j = (i + 1) % outline.length;
        const [a, b, c, d] = [rows[row][i], rows[row][j], rows[row + 1][i], rows[row + 1][j]];
        if (against) this.flat.push(a, c, b, b, c, d);
        else this.flat.push(a, b, c, b, d, c);
      }
    }
  }

  private lay(
    shape: Block,
    outline: readonly Point[],
    [mx, my]: Point,
    paint: Paint,
    lift: number,
    exactly = 0,
    wall = true
  ) {
    const count = outline.length;
    const against = turnOf(outline) < 0;
    const put = (x: number, y: number, raise: number) => this.above(shape, x, y, raise, paint);
    // Rings towards the middle, or a wide mouth would cut through the body.
    const extent = Math.max(...outline.map(([x, y]) => Math.hypot(x - mx, y - my)));
    const rings = exactly || Math.max(2, Math.ceil(extent / 0.24));
    const ids = Array.from({ length: rings }, (_, r) => {
      const share = 1 - r / rings;
      return outline.map(([x, y]) => put(mx + (x - mx) * share, my + (y - my) * share, lift));
    });
    const skirt = wall && outline.map(([x, y]) => put(x, y, -0.01));
    const centre = put(mx, my, lift);
    const face = (a: number, b: number, c: number) => (against ? this.flat.push(a, c, b) : this.flat.push(a, b, c));
    for (let i = 0; i < count; i += 1) {
      const j = (i + 1) % count;
      for (let r = 0; r < rings - 1; r += 1) {
        face(ids[r][i], ids[r][j], ids[r + 1][i]);
        face(ids[r][j], ids[r + 1][j], ids[r + 1][i]);
      }
      face(ids[rings - 1][i], ids[rings - 1][j], centre);
      if (!skirt) continue;
      face(skirt[i], skirt[j], ids[0][i]);
      face(skirt[j], ids[0][j], ids[0][i]);
    }
  }

  /** A line drawn on the front of a block. `width` is half of it, along 0..1. */
  stroke(shape: Block, points: readonly Point[], width: (t: number) => number, colour = TOY_INK, lift = 0.02) {
    const line: Point[] = [];
    for (let i = 0; i < points.length - 1; i += 1) {
      const [x, y] = points[i];
      const [toX, toY] = points[i + 1];
      const parts = Math.max(1, Math.ceil(Math.hypot(toX - x, toY - y) / 0.07));
      for (let j = 0; j < parts; j += 1) line.push([x + ((toX - x) * j) / parts, y + ((toY - y) * j) / parts]);
    }
    line.push(points[points.length - 1]);
    const ink = new Color(colour);
    const pairs = line.map(([x, y], i) => {
      const [ax, ay] = line[Math.max(0, i - 1)];
      const [bx, by] = line[Math.min(line.length - 1, i + 1)];
      const length = Math.hypot(bx - ax, by - ay) || 1;
      const half = width(i / (line.length - 1));
      return [1, -1].map((side) => {
        const px = x - ((by - ay) / length) * half * side;
        const py = y + ((bx - ax) / length) * half * side;
        const p = new Vector3(px, py, frontOf(shape, px, py));
        const normal = outwardOf(shape, p);
        return this.vertex(p.addScaledVector(normal, lift), normal, ink);
      });
    });
    for (let i = 0; i < pairs.length - 1; i += 1) {
      const [a, b] = pairs[i];
      const [c, d] = pairs[i + 1];
      this.flat.push(b, d, a, d, c, a);
    }
  }

  /** A cut stone standing on the front of a block. Colours: top left, top right, bottom left, bottom right. */
  gem(shape: Block, [x, y]: Point, halfWidth: number, halfHeight: number, depth: number, colours: readonly [string, string, string, string]) {
    const root = (at: number) => frontOf(shape, x, Math.min(at, shape.b * 0.985));
    const top = new Vector3(x, y + halfHeight, root(y + halfHeight) + depth * 0.55);
    const bottom = new Vector3(x, y - halfHeight, root(y - halfHeight) + 0.005);
    const left = new Vector3(x - halfWidth, y + 0.02, root(y) - 0.01);
    const right = new Vector3(x + halfWidth, y + 0.02, root(y) - 0.01);
    const front = new Vector3(x, y + 0.02, root(y) + depth);
    const inside = new Vector3(x, y, root(y) - 0.03);
    [[top, left, front], [top, front, right], [left, bottom, front], [front, bottom, right]].forEach((corners, i) => {
      const [a, b, c] = corners;
      const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      const colour = new Color(colours[i]);
      const ids = corners.map((p) => this.vertex(p, normal, colour, undefined, p.clone().sub(inside).normalize()));
      this.solid.push(ids[0], ids[1], ids[2]);
    });
  }

  /** Two geometries over the same vertices: everything, and what gets an outline. Dispose both. */
  build() {
    const sizes: Record<string, number> = { aMark: 2, aLight: 2, aBone: 1, aGlow: 1, aAlong: 1, aSway: 1 };
    const attributes = Object.entries(this.data).map(
      ([name, values]) => [name, new BufferAttribute(new Float32Array(values), sizes[name] ?? 3)] as const
    );
    const made = (indices: number[]) => {
      const geometry = new BufferGeometry();
      for (const [name, attribute] of attributes) geometry.setAttribute(name, attribute);
      geometry.setIndex(indices);
      return geometry;
    };
    return { body: made([...this.solid, ...this.front, ...this.flat]), hull: made([...this.solid, ...this.rim]) };
  }
}

const colourAt = (paint: Paint, p: Vector3) => (typeof paint === 'string' ? new Color(paint) : paint(p));
