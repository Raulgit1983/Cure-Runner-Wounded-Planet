import type { Point } from './engrave';

/**
 * The clef of the little staff, drawn with a broad pen: a line that swells and
 * thins. In staff spaces, y upwards, with the line of the Sol at 0. (The big
 * gold Nota Sol found at the end of the first world has its own drawing.)
 */
const PEN: ReadonlyArray<readonly [x: number, y: number, width: number]> = [
  [1.2, -0.52, 0.1],
  [0.86, -0.12, 0.16],
  [0.98, 0.5, 0.26],
  [1.56, 0.86, 0.34],
  [2.22, 0.6, 0.42],
  [2.5, -0.06, 0.42],
  [2.2, -0.72, 0.26],
  [1.5, -1.0, 0.16],
  [0.7, -0.78, 0.28],
  [0.2, -0.1, 0.44],
  [0.24, 0.8, 0.46],
  [0.82, 1.72, 0.4],
  [1.52, 2.5, 0.36],
  [1.94, 3.3, 0.36],
  [1.92, 4.0, 0.28],
  [1.64, 4.34, 0.12],
  [1.26, 3.96, 0.2],
  [1.1, 3.1, 0.24],
  [1.26, 1.9, 0.18],
  [1.52, 0.3, 0.17],
  [1.74, -1.1, 0.17],
  [1.72, -1.98, 0.18],
  [1.34, -2.46, 0.16],
  [0.86, -2.4, 0.14],
  [0.66, -2.08, 0.12]
];
export const CLEF_BALL = { x: 0.86, y: -1.98, radius: 0.32 };

/** One closed outline around the whole stroke. */
const around = (cuts: number): Point[] => {
  const line: Array<[number, number, number]> = [];
  for (let i = 0; i < PEN.length - 1; i += 1) {
    const [a, b, c, d] = [PEN[Math.max(0, i - 1)], PEN[i], PEN[i + 1], PEN[Math.min(PEN.length - 1, i + 2)]];
    for (let j = 0; j < cuts; j += 1) {
      const t = j / cuts;
      // Catmull-Rom: the pen passes through every point.
      const at = (k: 0 | 1 | 2) =>
        0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
      line.push([at(0), at(1), at(2)]);
    }
  }
  const [endX, endY, endWidth] = PEN[PEN.length - 1];
  line.push([endX, endY, endWidth]);
  const side = (way: 1 | -1) =>
    line.map(([x, y, width], i): Point => {
      const [fromX, fromY] = line[Math.max(0, i - 1)];
      const [toX, toY] = line[Math.min(line.length - 1, i + 1)];
      const length = Math.hypot(toX - fromX, toY - fromY) || 1;
      const half = (way * width) / 2;
      return [x - ((toY - fromY) / length) * half, y + ((toX - fromX) / length) * half];
    });
  return [...side(1), ...side(-1).reverse()];
};
export const CLEF: readonly Point[] = around(5);
