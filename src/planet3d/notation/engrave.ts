import type { SymbolId } from '../contracts';
import { symbols } from '../game/notation';

/**
 * How written music looks: every proportion and every outline, in one place.
 * The path (3D), the staff above it and the symbols page all draw from here, so
 * a negra is the same negra everywhere. No three.js and no canvas: only numbers.
 *
 * The unit is the width of a note head. The origin of a symbol is the centre of
 * its first head (that point sits on the beat). y grows upwards.
 * A head is one staff space high, so a space is about 0.7 of these units.
 */
export type Point = readonly [number, number];

export const SPACE = 0.7;
/** Half axes and tilt of the outer edge, and of the hole of the open heads. */
export const HEADS = {
  full: { rx: 0.5, ry: 0.35, tilt: 0.36, hole: null },
  open: { rx: 0.5, ry: 0.36, tilt: 0.36, hole: { rx: 0.42, ry: 0.2, tilt: 0.54 } },
  whole: { rx: 0.62, ry: 0.37, tilt: 0, hole: { rx: 0.29, ry: 0.21, tilt: 2.2 } }
} as const;
export type HeadShape = keyof typeof HEADS;

export const STEM = {
  /** Its outer side touches the side of the head. */
  outer: 0.49,
  width: 0.15,
  /** It starts a little above the centre, where the slanted head is widest. */
  foot: 0.1,
  /**
   * On an open head it follows the ring instead, or its corner would show in the
   * hole. From the side of the hole outwards, measured from the centre of the head.
   */
  openFoot: [[0.34, 0.318], [0.43, 0.25], [0.49, 0.1]] as readonly Point[],
  /** Three and a half spaces, measured from the centre of the head. */
  length: 2.45
};
export const BEAM = {
  /** Half a space, and a third of a space of air before the next one. */
  thick: 0.35,
  next: 0.58,
  /** Steepest climb, about ten degrees. */
  slope: 0.18,
  /** No stem of a group is shorter than this: one beam, two beams. */
  shortest: [2.25, 2.65]
};
export const DOT = { x: 0.95, radius: 0.145, raise: SPACE / 2 };

/** Distance from the centre to the edge of a tilted ellipse, looking along `angle`. */
const reachOf = ({ rx, ry, tilt }: { rx: number; ry: number; tilt: number }, angle: number) =>
  (rx * ry) / Math.hypot(ry * Math.cos(angle - tilt), rx * Math.sin(angle - tilt));

/** Edge of a head, or of its hole, as points around the centre. */
export const headRing = (shape: HeadShape, ring: 'edge' | 'hole', count: number, wobble = 0): Point[] => {
  const ellipse = ring === 'edge' ? HEADS[shape] : HEADS[shape].hole;
  if (!ellipse) return [];
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    const reach = reachOf(ellipse, angle) * (1 + wobble * Math.sin(angle * 3 + 0.4));
    return [Math.cos(angle) * reach, Math.sin(angle) * reach];
  });
};

/** Follows curves given as [bend, bend, end]; a lone [end] is a straight line. */
const trace = (from: Point, parts: ReadonlyArray<readonly Point[]>, cuts: number): Point[] => {
  const line: Point[] = [from];
  let start = from;
  for (const part of parts) {
    const end = part[part.length - 1];
    if (part.length === 1) line.push(end);
    else {
      const [a, b] = part;
      for (let i = 1; i <= cuts; i += 1) {
        const t = i / cuts;
        const u = 1 - t;
        const mix = (axis: 0 | 1) => u ** 3 * start[axis] + 3 * u * u * t * a[axis] + 3 * u * t * t * b[axis] + t ** 3 * end[axis];
        line.push([mix(0), mix(1)]);
      }
    }
    start = end;
  }
  // The outline closes by itself.
  const [firstX, firstY] = line[0];
  const [lastX, lastY] = line[line.length - 1];
  if (Math.hypot(firstX - lastX, firstY - lastY) < 1e-6) line.pop();
  return line;
};

/** The flag of a lone corchea. Its origin is the outer top corner of the stem. */
export const FLAG: readonly Point[] = trace(
  [-STEM.width, 0],
  [
    [[0, 0]],
    [[0.02, -0.42], [0.3, -0.62], [0.5, -0.92]],
    [[0.72, -1.24], [0.72, -1.62], [0.5, -1.98]],
    [[0.56, -1.62], [0.52, -1.36], [0.3, -1.12]],
    [[0.18, -0.99], [0.04, -0.9], [-STEM.width, -0.86]]
  ],
  4
);

/** The quarter rest, three spaces high, centred on its beat. */
export const REST: readonly Point[] = trace(
  [-0.27, 1.12],
  [
    [[-0.27, 1.22], [-0.18, 1.24], [-0.12, 1.16]],
    [[0.04, 0.94], [0.2, 0.76], [0.34, 0.58]],
    [[0.41, 0.48], [0.38, 0.42], [0.32, 0.36]],
    [[0.12, 0.17], [0.08, 0.02], [0.2, -0.14]],
    [[0.28, -0.26], [0.36, -0.36], [0.45, -0.46]],
    [[0.51, -0.54], [0.44, -0.61], [0.36, -0.57]],
    [[0.13, -0.47], [-0.06, -0.55], [-0.07, -0.73]],
    [[-0.07, -0.88], [0.02, -1], [0.12, -1.1]],
    [[0.17, -1.17], [0.11, -1.22], [0.05, -1.19]],
    [[-0.2, -1.07], [-0.39, -0.87], [-0.39, -0.63]],
    [[-0.38, -0.38], [-0.2, -0.27], [0.02, -0.31]],
    [[-0.1, -0.14], [-0.22, 0], [-0.34, 0.14]],
    [[-0.41, 0.23], [-0.4, 0.29], [-0.33, 0.35]],
    [[-0.1, 0.55], [-0.06, 0.7], [-0.16, 0.88]]
  ],
  3
);
/** Highest and lowest point of the rest. */
export const REST_REACH = 1.21;

export interface Stem {
  /** Left side of the stem, and where it leaves the head and ends. */
  x: number;
  from: number;
  to: number;
}
export interface Beam {
  /** Left and right end, and the edge away from the heads at both. */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
export interface Engraving {
  /** Stems hang from the left side of the heads, as on a staff above its middle line. */
  down: boolean;
  /** One per head; empty for a redonda. */
  stems: Stem[];
  /** The first is the main beam. Each is `BEAM.thick` deep, towards the heads. */
  beams: Beam[];
}

/**
 * Stems and beams of one symbol whose heads are at `xs`, `ys`. The stems of a
 * group end on the main beam; the beam follows the tune at half its slope.
 */
export const engrave = (symbol: SymbolId, xs: readonly number[], ys: readonly number[], down = false): Engraving => {
  const spec = symbols[symbol];
  if (spec.head === 'none' || spec.head === 'whole') return { down, stems: [], beams: [] };
  // Work as if the stems went up, and turn the result over for the others.
  const way = down ? -1 : 1;
  const left = down ? -STEM.outer : STEM.outer - STEM.width;
  const heights = ys.map((y) => y * way);
  const last = xs.length - 1;

  let slope = 0;
  let raise = heights[0] + STEM.length;
  if (last > 0) {
    slope = ((heights[last] - heights[0]) / (xs[last] - xs[0])) * 0.5;
    slope = Math.max(-BEAM.slope, Math.min(BEAM.slope, slope));
    // A tune that peaks inside the group gets a level beam, as in print.
    const ends = Math.max(heights[0], heights[last]);
    if (heights.some((y, i) => i > 0 && i < last && y > ends)) slope = 0;
    const shortest = BEAM.shortest[spec.beams.length - 1];
    raise = Math.max(...heights.map((y, i) => y + shortest - slope * (xs[i] - xs[0])));
  }
  /** The outer edge of the main beam over `x`. */
  const edge = (x: number) => raise + slope * (x - xs[0] - left);

  return {
    down,
    stems: xs.map((x, i) => ({
      x: x + left,
      from: way * (heights[i] + STEM.foot),
      to: way * (last > 0 ? edge(x + left + STEM.width / 2) : raise)
    })),
    beams: spec.beams.map(([from, to], row) => {
      const x0 = xs[from] + left;
      const x1 = xs[to] + left + STEM.width;
      return { x0, x1, y0: way * (edge(x0) - row * BEAM.next), y1: way * (edge(x1) - row * BEAM.next) };
    })
  };
};

/** Where the heads of a symbol stand if a beat is `beat` wide: spacing is time. */
export const headsAt = (symbol: SymbolId, beat: number) => symbols[symbol].heads.map(({ at }) => at * beat);

/** From the beat of the head to the end of its sound. Only values of two beats or more show it. */
export const bandOf = ({ beat, beats }: { beat: number; beats: number }) =>
  beats >= 2 ? { from: beat, to: beat + beats } : null;

// ------------------------------------------------------------- on the staff
const DIATONIC = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
/** Half spaces above the bottom line (E4 = 0) of a white key: even = on a line. */
export const staffStep = (midi: number) => Math.floor(midi / 12) * 7 + DIATONIC[midi % 12] - 37;
/** A dot stands in a space: beside the head, or half a space up from a line. */
export const dotRaise = (step: number) => (step % 2 === 0 ? DOT.raise : 0);
const MIDDLE_LINE = 4;
/**
 * Stems go down from the middle line up. A group follows the head farthest from
 * that line, and goes down when both sides pull the same.
 */
export const stemsDown = (steps: readonly number[]) => {
  const above = Math.max(...steps) - MIDDLE_LINE;
  const below = MIDDLE_LINE - Math.min(...steps);
  return above >= below;
};
/** Steps of the short lines a head needs outside the five. */
export const ledgerSteps = (step: number) => {
  const lines: number[] = [];
  for (let line = -2; line >= step; line -= 2) lines.push(line);
  for (let line = 10; line <= step; line += 2) lines.push(line);
  return lines;
};
