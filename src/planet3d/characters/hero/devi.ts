import { Color } from 'three';
import { mixInk, ToyBuilder, type Block, type Point } from '../../render/toy';
import { at, BONE, browGem, canLight, drawn, hangFrom, horn, knob, shaded, swell, washed, type HeroModel } from './rig';

/** The loud one: long swept horns, an enormous mouth, two fangs that do not match. */
const body: Block = { a: 0.525, b: 0.5, c: 0.47, n: 3.2, crown: 1.65 };

const joints: HeroModel['joints'] = {
  hornL: [-0.36, 0.3, -0.18],
  hornR: [0.37, 0.29, -0.18],
  handL: [-0.47, -0.22, -0.13],
  handR: [0.47, -0.17, -0.13],
  eye: [0.26, 0.07, 0.42],
  mouth: [0, -0.1, 0.42],
  gem: [0.085, 0.3, 0.4]
};

const MOUTH: Point[] = [
  [-0.44, -0.12], [-0.37, -0.045], [-0.28, -0.03], [-0.19, -0.085], [-0.09, -0.14], [0.03, -0.155],
  [0.15, -0.135], [0.27, -0.06], [0.37, -0.04], [0.42, -0.09], [0.44, -0.18], [0.43, -0.27],
  [0.4, -0.33], [0.34, -0.37], [0.25, -0.355], [0.15, -0.315], [0.05, -0.3], [-0.05, -0.31], [-0.15, -0.345],
  [-0.24, -0.38], [-0.32, -0.39], [-0.39, -0.35], [-0.43, -0.27]
];
/** Runs along the lower edge of the mouth, from one corner to the other. */
const LIP: Point[] = [
  [-0.425, -0.3], [-0.39, -0.362], [-0.32, -0.406], [-0.24, -0.4], [-0.15, -0.366], [-0.05, -0.333], [0.05, -0.322], [0.15, -0.337], [0.25, -0.376],
  [0.335, -0.388], [0.395, -0.35], [0.425, -0.285]
];
const FANG_LEFT = drawn([[-0.43, -0.125], [-0.36, -0.065], [-0.28, -0.045], [-0.222, -0.065], [-0.222, -0.2], [-0.218, -0.36], [-0.218, -0.36], [-0.32, -0.255]], 0.11);
const FANG_RIGHT = drawn([[0.255, -0.09], [0.32, -0.058], [0.38, -0.065], [0.383, -0.115], [0.345, -0.21], [0.297, -0.31], [0.297, -0.31], [0.268, -0.19]], 0.11);
const EYE = drawn([
  [0.105, 0.055], [0.18, 0.112], [0.27, 0.122], [0.335, 0.17], [0.395, 0.19], [0.42, 0.15], [0.42, 0.02], [0.385, 0.005],
  [0.315, 0.03], [0.26, -0.005], [0.18, -0.035], [0.125, 0]
], 0.07);

export const createDevi = (): HeroModel => {
  const toy = new ToyBuilder();
  const parts = { body, joints };

  toy.facesLens = true;
  hangFrom(toy, parts, 'body');
  toy.block(body, 7, washed('#c93a2b', '#f9543c', '#ff8a68', (p) => 0.55 + p.y * 0.95 + p.x * 0.3));

  // Yellow along the outer edge, a dark band beside it, light on the inside.
  const hornPaint = (outer: 1 | -1) => (t: number, theta: number) => {
    const side = -Math.cos(theta) * outer;
    if (side > 0.8) return new Color(t < 0.5 ? '#c6cc18' : '#b8432f');
    if (side > 0.1) return mixInk('#a93a34', '#e0573f', t);
    return mixInk('#f0523a', '#ffa581', t * 1.15);
  };
  hangFrom(toy, parts, 'hornL');
  horn(toy, [at(-0.34, 0.23, -0.18), at(-0.68, 0.62, -0.18), at(-0.44, 0.985, -0.12)], 0.17, hornPaint(-1));
  hangFrom(toy, parts, 'hornR');
  horn(toy, [at(0.35, 0.22, -0.18), at(0.75, 0.6, -0.18), at(0.675, 0.89, -0.12)], 0.165, hornPaint(1));

  hangFrom(toy, parts, 'body');
  const spike = (t: number, theta: number) => new Color(Math.sin(theta) < 0 && t < 0.7 ? '#c6cc18' : '#e8543c');
  horn(toy, [at(-0.44, 0.09, -0.16), at(-0.58, 0.13, -0.16), at(-0.655, 0.3, -0.16)], 0.085, spike, 4, 5);
  horn(toy, [at(0.45, 0.1, -0.16), at(0.58, 0.13, -0.16), at(0.65, 0.28, -0.16)], 0.08, spike, 4, 5);

  // No legs, and hands like two stones on a short wrist: he has no more in any drawing.
  const hand = (name: 'handL' | 'handR', side: 1 | -1, x: number, y: number) => {
    hangFrom(toy, parts, name);
    const [fromX, fromY, z] = joints[name];
    knob(
      toy,
      at(fromX - side * 0.06, fromY + 0.01, z),
      at(x + side * 0.125, y - 0.01, z),
      [0.085, 0.078, 0.11, 0.132, 0.132, 0.112, 0.07],
      (t, theta) => mixInk('#cf3c2b', '#ff7a55', 0.5 + Math.sin(theta) * 0.1 + t * 0.35),
      8
    );
  };
  hand('handL', -1, -0.65, -0.26);
  hand('handR', 1, 0.645, -0.18);

  hangFrom(toy, parts, 'gem');
  browGem(toy, body, [0.085, 0.385], 0.056, 0.115, 0.07);

  // The eye that was scribbled out: twice over on one stroke, once on the other.
  hangFrom(toy, parts, 'body');
  toy.stroke(body, [[-0.385, 0.28], [-0.2, 0.155], [0.012, -0.015]], swell(0.033));
  toy.stroke(body, [[-0.35, 0.215], [-0.2, 0.125], [-0.045, 0.005]], swell(0.019));
  toy.stroke(body, [[0.045, 0.245], [-0.06, 0.205], [-0.19, 0.12], [-0.4, 0.012]], swell(0.017));

  hangFrom(toy, parts, 'mouth');
  // Dark at the corners, red in the middle; at the finish it lights from inside.
  toy.sticker(
    body,
    MOUTH,
    (p) => {
      const deep = Math.min(1, Math.abs(p.x) / 0.42);
      toy.glow = Math.max(0, 1 - (p.x / 0.36) ** 2 - ((p.y + 0.23) / 0.17) ** 2);
      return mixInk('#b0424a', '#3f161c', deep * deep * 1.1 + Math.max(0, -0.05 - p.y) * 0.2);
    },
    { lift: 0.022, border: 0.02, rings: 3 }
  );
  toy.glow = 0;
  // The lip is a fold of his own red, with its line under it.
  const lip = drawn(LIP, 0.065, false);
  const full = (t: number) => 0.004 + 0.022 * Math.sin(Math.PI * t) ** 0.8;
  toy.stroke(body, lip.map(([x, y]): Point => [x, y - 0.006]), (t) => full(t) + 0.008, undefined, 0.038);
  toy.stroke(body, lip, full, '#fb6a4f', 0.044);
  toy.sticker(body, FANG_LEFT, shaded({ x: -0.29, y: -0.17 }, 0.2), { lift: 0.05 });
  toy.sticker(body, FANG_RIGHT, shaded({ x: 0.33, y: -0.14 }, 0.16), { lift: 0.045, border: 0.015 });

  hangFrom(toy, parts, 'eye');
  toy.sticker(body, EYE, canLight(toy, shaded({ x: 0.26, y: 0.08 }, 0.16)), { lift: 0.03 });

  return { builder: toy, body, joints, size: 1.6 / 1.48, lights: [{ bone: BONE.mouth, colour: '#d6e00e', strength: 0.8 }] };
};
