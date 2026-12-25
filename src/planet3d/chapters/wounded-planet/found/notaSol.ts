import { CatmullRomCurve3, Color, Vector3 } from 'three';
import { bow, frontOf, mixInk, ToyBuilder, type Block, type Point } from '../../../render/toy';

/**
 * The Nota Sol: one gold line on an oval of paper, in a gold rim. It is the
 * keepsake of the 2D game (`createRewardArt`), point by point, made solid. The
 * numbers below are its drawing in pixels, y downwards; `U` makes them units.
 */
const U = 0.0165;
const at = (x: number, y: number): Point => [x * U, -y * U];

/** The one line of the clef, from the ball below to the end of the curl. */
const CLEF: ReadonlyArray<Point> = [
  [-7, 28], [1, 33], [8, 25], [4, 6], [-3, -17], [-4, -31], [2, -38], [7, -30], [3, -19], [-12, -3], [-14, 9], [-5, 19],
  [9, 15], [14, 4], [7, -5], [-3, -5], [-7, 2], [-3, 9]
];
const PAPER: Block = { a: 26 * U, b: 35 * U, c: 0.07, n: 2 };
const RIM = { x: 27.5, y: 37.5 };

const GOLD = '#b58236';
const RIM_GOLD = '#d9a94f';
const EDGE = '#fff0b1';

export const buildNotaSol = (light: boolean) => {
  const toy = new ToyBuilder();

  toy.glow = 0.7;
  toy.block(PAPER, light ? 5 : 8, (p) => mixInk('#fbf1d6', '#e2cfa4', Math.hypot(p.x / PAPER.a, p.y / PAPER.b) ** 4));
  for (let y = -17; y <= 19; y += 9) {
    const [half] = at(19, 0);
    toy.stroke(PAPER, [[-half, -y * U], [0, -y * U], [half, -y * U]], () => 0.0085, '#8d7350', 0.006);
  }

  const turns = light ? 28 : 44;
  toy.glow = 0.35;
  toy.loft({
    path: Array.from({ length: turns + 1 }, (_, i) => {
      const angle = (i / turns) * Math.PI * 2;
      return new Vector3(Math.sin(angle) * RIM.x * U, Math.cos(angle) * RIM.y * U, 0);
    }),
    profile: () => [0.05, 0.075],
    sides: 8,
    // Lighter along the front, as the line around it in the drawing.
    paint: (_, theta) => mixInk(RIM_GOLD, EDGE, Math.max(0, Math.cos(theta)) ** 3 * 0.75)
  });

  // The line climbs a little as it goes, so it passes over itself, not through.
  const curve = new CatmullRomCurve3(
    CLEF.map(([x, y], i) => {
      const [px, py] = at(x, y);
      return new Vector3(px, py, Math.max(frontOf(PAPER, px, py), 0.035) + 0.025 + (i / CLEF.length) * 0.1);
    }),
    false,
    'centripetal'
  );
  toy.glow = 1;
  toy.loft({
    path: curve.getSpacedPoints(light ? 60 : 96),
    // Thin where it starts and ends, broad in its belly, as a pen draws it.
    profile: (t) => {
      const wide = 0.024 + 0.017 * Math.sin(Math.min(1, t * 1.02) * Math.PI) ** 0.7;
      return [wide, wide * 0.95];
    },
    sides: 7,
    paint: (_, theta) => new Color(GOLD).lerp(new Color('#ffcf5e'), 0.35 + 0.65 * Math.max(0, Math.cos(theta))),
    cap: true
  });
  const [ballX, ballY] = at(-7, 28);
  toy.block({ a: 0.068, b: 0.068, c: 0.05, n: 2.2 }, 4, (p) => mixInk(GOLD, EDGE, p.y / 0.068), new Vector3(ballX, ballY, curve.points[0].z + 0.045));

  // The green drop that hangs from it.
  toy.glow = 0.2;
  const [, dropY] = at(0, 40);
  toy.loft({
    path: bow(new Vector3(0, dropY + 0.02, 0), new Vector3(0, dropY - 0.06, 0), new Vector3(0, dropY - 0.17, 0), 7),
    profile: (t) => [0.062 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)), 0.05 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88))],
    sides: 8,
    paint: (t) => mixInk('#6c9d7e', '#a9d3ae', t)
  });
  return toy;
};
