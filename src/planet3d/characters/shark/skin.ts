import { Color, Matrix4, Vector3 } from 'three';
import { TOY_INK, ToyBuilder, type Point } from '../../render/toy';

/**
 * Tiburoncín's round body and what is drawn on it. The shared kit lays its
 * cut-outs on the FRONT of a block; his eyes, cheeks and gills go round the
 * sides, so here a drawing can be laid anywhere: every point is found by its
 * direction from the middle of the body.
 */
const WIDE = 0.45;
const TALL = 0.42;
const FRONT = 0.45;
const BACK = 0.74;
/** Between a ball (2) and a pressed block (3). */
const SOFT = 2.35;

/** Where the skin is in that direction. The back narrows and lifts to the tail. */
export const skinAt = (toward: Vector3, out = new Vector3()) => {
  const deep = toward.z > 0 ? FRONT : BACK;
  const reach =
    (Math.abs(toward.x / WIDE) ** SOFT + Math.abs(toward.y / TALL) ** SOFT + Math.abs(toward.z / deep) ** SOFT) ** (-1 / SOFT);
  out.copy(toward).multiplyScalar(reach);
  if (out.z < 0) {
    const back = (out.z / BACK) ** 2;
    const slim = 1 - 0.5 * back;
    out.set(out.x * slim, out.y * slim + 0.05 * back, out.z);
  }
  return out;
};

/**
 * The shared builder, plus paper: a cut-out that brings its own ink. Without an
 * ink copy behind it no black specks look out where he turns away from us.
 */
export class PaperBuilder extends ToyBuilder {
  private readonly paper = new Set<number>();
  private sheets = 0;

  /** What the graphics card draws: paper once, everything else with its ink. */
  override get triangles() {
    return super.triangles - this.sheets;
  }

  sheet(a: number, b: number, c: number) {
    this.paper.add(a).add(b).add(c);
    this.sheets += 1;
    this.triangle(a, b, c);
  }

  override build() {
    const made = super.build();
    const all = made.hull.getIndex();
    const kept: number[] = [];
    if (all) {
      for (let i = 0; i < all.count; i += 3) {
        if (!this.paper.has(all.getX(i))) kept.push(all.getX(i), all.getX(i + 1), all.getX(i + 2));
      }
    }
    made.hull.setIndex(kept);
    return made;
  }
}

/** Direction the skin faces there: across two tiny steps on it. */
const facingAt = (toward: Vector3) => {
  const unit = toward.clone().normalize();
  const side = Math.abs(unit.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
  const u = side.clone().cross(unit).normalize().multiplyScalar(0.01);
  const v = unit.clone().cross(u);
  const step = (offset: Vector3) => skinAt(unit.clone().add(offset)).sub(skinAt(unit.clone().sub(offset)));
  return step(u).cross(step(v)).normalize();
};

/** Above 0 on one side of a coloured border, below 0 on the other. */
export type Border = (p: Vector3) => number;

/**
 * The body, cut exactly along its colour borders: `colours[0]` above the first
 * border, `colours[1]` under it, `colours[2]` under the second one, and so on.
 */
export const paintBody = (builder: ToyBuilder, cells: number, borders: readonly Border[], colours: readonly string[]) => {
  const paints = colours.map((colour) => new Color(colour));
  /** What he has white gives off a little light, or the pencil turns it grey. */
  const bright = paints.map(({ r, g, b }) => (Math.min(r, g, b) > 0.85 ? 1 : 0));
  const known = new Map<string, number>();
  const put = (toward: Vector3, paint: number) => {
    const key = `${paint}|${toward.toArray().map((v) => Math.round(v * 1e4)).join()}`;
    let id = known.get(key);
    if (id === undefined) {
      const at = skinAt(toward);
      // Pencil strokes run round him from the nose to the tail.
      builder.glow = bright[paint];
      id = builder.vertex(at, facingAt(toward), paints[paint], [at.z, Math.atan2(at.x, at.y) * 0.4]);
      builder.glow = 0;
      known.set(key, id);
    }
    return id;
  };
  const fan = (corners: readonly Vector3[], paint: number) => {
    const ids = corners.map((corner) => put(corner, paint));
    for (let i = 1; i < ids.length - 1; i += 1) {
      if (ids[0] !== ids[i] && ids[i] !== ids[i + 1] && ids[0] !== ids[i + 1]) builder.triangle(ids[0], ids[i], ids[i + 1]);
    }
  };
  const cut = (corners: readonly Vector3[], paint: number) => {
    if (corners.length < 3) return;
    if (paint === borders.length) return fan(corners, paint);
    const above: Vector3[] = [];
    const below: Vector3[] = [];
    const height = corners.map((corner) => borders[paint](skinAt(corner)));
    corners.forEach((corner, i) => {
      const j = (i + 1) % corners.length;
      if (height[i] >= 0) above.push(corner);
      if (height[i] <= 0) below.push(corner);
      if (height[i] * height[j] < 0) {
        const edge = corner.clone().lerp(corners[j], height[i] / (height[i] - height[j])).normalize();
        above.push(edge);
        below.push(edge);
      }
    });
    if (above.length > 2) fan(above, paint);
    cut(below, paint + 1);
  };

  const spread = (t: number) => Math.tan((((t / cells) * 2 - 1) * Math.PI) / 4);
  for (const [i, j, k] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) {
    for (const side of [1, -1]) {
      const corner = (u: number, w: number) => {
        const q = [0, 0, 0];
        q[i] = spread(u);
        q[j] = spread(w);
        q[k] = side;
        return new Vector3(...q).normalize();
      };
      for (let u = 0; u < cells; u += 1) {
        for (let w = 0; w < cells; w += 1) {
          const [a, b, c, d] = [corner(u, w), corner(u + 1, w), corner(u + 1, w + 1), corner(u, w + 1)];
          const quads = side > 0 ? [[a, b, d], [b, c, d]] : [[a, d, b], [b, d, c]];
          for (const triangle of quads) cut(triangle, 0);
        }
      }
    }
  }
};

/** A flat sheet of paper touching the skin at one place; drawings are given on it. */
export interface Sheet {
  /** Where it touches, for a pivot. */
  readonly at: Vector3;
  readonly facing: Vector3;
  /** Sideways and up on the sheet. */
  readonly across: Vector3;
  readonly up: Vector3;
}

export const sheetAt = (toward: Vector3): Sheet => {
  const facing = facingAt(toward);
  const across = new Vector3(0, 1, 0).cross(facing).normalize();
  return { at: skinAt(toward), facing, across, up: facing.clone().cross(across) };
};

/** Draws on the skin through a sheet. `into` = the pivot the drawing hangs from. */
export const createPen = (builder: PaperBuilder, sheet: Sheet, into: Matrix4 = new Matrix4()) => {
  const inverse = into.clone().invert();
  const press = ([x, y]: Point, lift: number, colour: Color) => {
    const toward = sheet.at.clone().addScaledVector(sheet.across, x).addScaledVector(sheet.up, y);
    const facing = facingAt(toward);
    const at = skinAt(toward).addScaledVector(facing, lift);
    return builder.vertex(at.applyMatrix4(inverse), facing.transformDirection(inverse), colour, [x, y]);
  };
  const lay = (outline: readonly Point[], colour: Color, lift: number, heart?: Point) => {
    const count = outline.length;
    const middle: Point = heart ?? [
      outline.reduce((sum, [x]) => sum + x, 0) / count,
      outline.reduce((sum, [, y]) => sum + y, 0) / count
    ];
    // One more ring where the shape is wide enough to sink into the round body.
    const extent = Math.max(...outline.map(([x, y]) => Math.hypot(x - middle[0], y - middle[1])));
    const shares = extent > 0.13 ? [1, 0.55] : [1];
    const rings = shares.map((share) =>
      outline.map(([x, y]) => press([middle[0] + (x - middle[0]) * share, middle[1] + (y - middle[1]) * share], lift, colour))
    );
    const centre = press(middle, lift, colour);
    for (let i = 0; i < count; i += 1) {
      const j = (i + 1) % count;
      for (let r = 0; r < rings.length - 1; r += 1) {
        builder.sheet(rings[r][i], rings[r][j], rings[r + 1][i]);
        builder.sheet(rings[r][j], rings[r + 1][j], rings[r + 1][i]);
      }
      const inner = rings[rings.length - 1];
      builder.sheet(inner[i], inner[j], centre);
    }
  };
  return {
    /**
     * A cut-out. The outline goes against the clock. It is filled from its
     * middle, or from `heart` when a hollow edge would hide the middle.
     */
    shape(outline: readonly Point[], colour: string, lift: number, border = 0, heart?: Point) {
      if (border > 0) {
        const count = outline.length;
        const grown = outline.map(([x, y], i): Point => {
          const [beforeX, beforeY] = outline[(i + count - 1) % count];
          const [afterX, afterY] = outline[(i + 1) % count];
          const length = Math.hypot(afterX - beforeX, afterY - beforeY) || 1;
          return [x + ((afterY - beforeY) / length) * border, y + ((beforeX - afterX) / length) * border];
        });
        lay(grown, new Color(TOY_INK), lift - 0.009, heart);
      }
      lay(outline, new Color(colour), lift, heart);
    },
    /** A line with the pressure of a pencil. `width` is half of it, along 0..1. */
    line(points: readonly Point[], width: (t: number) => number, colour = TOY_INK, lift = 0.012) {
      const ink = new Color(colour);
      const last = points.length - 1;
      const pairs = points.map(([x, y], i) => {
        const [ax, ay] = points[Math.max(0, i - 1)];
        const [bx, by] = points[Math.min(last, i + 1)];
        const length = Math.hypot(bx - ax, by - ay) || 1;
        const half = width(i / last);
        const [dx, dy] = [(-(by - ay) / length) * half, ((bx - ax) / length) * half];
        return [press([x + dx, y + dy], lift, ink), press([x - dx, y - dy], lift, ink)];
      });
      for (let i = 0; i < last; i += 1) {
        const [a, b] = pairs[i];
        const [c, d] = pairs[i + 1];
        builder.sheet(b, d, a);
        builder.sheet(d, c, a);
      }
    }
  };
};

/** An egg shape on a sheet. */
export const oval = (x: number, y: number, wide: number, tall: number, points: number, tilt = 0): Point[] =>
  Array.from({ length: points }, (_, i) => {
    const angle = (i / points) * Math.PI * 2;
    const [px, py] = [Math.cos(angle) * wide, Math.sin(angle) * tall];
    return [x + px * Math.cos(tilt) - py * Math.sin(tilt), y + px * Math.sin(tilt) + py * Math.cos(tilt)];
  });

export interface Fin {
  /** [towards the nose, away from the body] of the front edge, from root to tip. */
  lead: readonly Point[];
  /** The same for the back edge: as many points. */
  trail: readonly Point[];
  thick: number;
  /** Colour of the front edge, of the blade, and of the blade's other side. */
  edge: string;
  blade: string;
  under?: string;
}

const ACROSS = [0, 0.2, 0.6, 1];

/** A soft cushion between two curves. Its own frame: z to the nose, y out, x its flat side. */
export const addFin = (builder: ToyBuilder, { lead, trail, thick, edge, blade, under = blade }: Fin, place = new Matrix4()) => {
  const last = lead.length - 1;
  const at = (i: number, q: number, side: number) => {
    const t = i / last;
    const [z, y] = [0, 1].map((k) => lead[i][k] + (trail[i][k] - lead[i][k]) * q);
    const round = i === last ? 0 : Math.sqrt(Math.sin(Math.PI * q)) * (1 - t * 0.6);
    const position = new Vector3(side * thick * round, y, z);
    const flat = 1 - 2 * q;
    // The rim is shared by both sides, so the ink round it cannot split.
    const hull =
      i === last ? new Vector3(0, 1, 0) : q === 0 || q === 1 ? new Vector3(0, 0.25, flat) : new Vector3(side, 0, flat * 0.3);
    return { position, normal: new Vector3(side, i === last ? 0.4 : 0, flat * 0.8).normalize(), hull: hull.normalize() };
  };
  for (const side of [1, -1]) {
    for (let span = 0; span < ACROSS.length - 1; span += 1) {
      const colour = new Color(span === 0 ? edge : side > 0 ? blade : under);
      const rows = lead.map((_, i) =>
        [ACROSS[span], ACROSS[span + 1]].map((q) => {
          const { position, normal, hull } = at(i, q, side);
          const mark: Point = [position.z, position.y];
          return builder.vertex(
            position.applyMatrix4(place),
            normal.transformDirection(place),
            colour,
            mark,
            hull.transformDirection(place)
          );
        })
      );
      for (let i = 0; i < last; i += 1) {
        const [a, b] = rows[i];
        const [c, d] = rows[i + 1];
        const faces = [[a, b, c], [b, d, c]];
        for (const [p, q, r] of faces) {
          if (side > 0) builder.triangle(p, q, r);
          else builder.triangle(p, r, q);
        }
      }
    }
  }
};
