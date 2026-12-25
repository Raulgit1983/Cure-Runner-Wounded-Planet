import type { Direction } from '../../contracts';
import { between, createRandom } from '../../core/random';

/**
 * The ground of the mountain: a ball cut into large slabs of slate, pure and
 * without three. Around each centre goes everything that is nearer to it than to
 * any other, less a crack on every side.
 */
export interface Plate {
  centre: Direction;
  /** Corners in order, counter-clockwise from outside. */
  outline: Direction[];
}

const COUNT = 154;
/** Half the width of a crack, in radians. */
const CRACK = 0.0042;

const unit = ([x, y, z]: Direction): Direction => {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
};
const cross = (a: Direction, b: Direction): Direction => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
];
const dot = (a: Direction, b: Direction) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Two directions along the ground at a place; with the outward one they make a right-handed frame. */
export const alongGround = (at: Direction): [Direction, Direction] => {
  const first = unit(cross(Math.abs(at[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], at));
  return [first, cross(at, first)];
};

const seeds = () => {
  const random = createRandom(2024);
  const turn = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: COUNT }, (_, i): Direction => {
    const z = 1 - ((i + 0.5) / COUNT) * 2 + between(random, -0.06, 0.06);
    // Pushed about a good deal: broken slabs, not tiles.
    const angle = i * turn + between(random, -0.3, 0.3);
    const flat = Math.sqrt(Math.max(0, 1 - Math.min(0.999, Math.abs(z)) ** 2));
    return unit([Math.cos(angle) * flat, Math.sin(angle) * flat, z]);
  });
};

export const createPlates = (): Plate[] => {
  const centres = seeds();
  return centres.map((centre, index) => {
    const [first, second] = alongGround(centre);
    // A wide square on the ground, cut by the line half way to each neighbour.
    let outline = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(
      ([a, b]): Direction => [
        centre[0] + first[0] * a + second[0] * b,
        centre[1] + first[1] * a + second[1] * b,
        centre[2] + first[2] * a + second[2] * b
      ]
    );
    centres.forEach((other, j) => {
      if (j === index || dot(centre, other) < 0.6) return;
      const side = unit([centre[0] - other[0], centre[1] - other[1], centre[2] - other[2]]);
      const inside = (p: Direction) => dot(p, side) - CRACK * Math.hypot(...p);
      const kept: Direction[] = [];
      outline.forEach((point, k) => {
        const next = outline[(k + 1) % outline.length];
        const here = inside(point);
        const there = inside(next);
        if (here >= 0) kept.push(point);
        if (here >= 0 !== there >= 0) {
          const t = here / (here - there);
          kept.push([point[0] + (next[0] - point[0]) * t, point[1] + (next[1] - point[1]) * t, point[2] + (next[2] - point[2]) * t]);
        }
      });
      outline = kept;
    });
    return { centre, outline: outline.map(unit) };
  });
};
