import { mixInk, ToyBuilder, type Block } from '../../render/toy';
import { at, BONE, browGem, canLight, drawn, hangFrom, horn, knob, shaded, swell, washed, type HeroModel } from './rig';

/** The stubborn one: a squared head, one calm eye, and a mouth that never bends. */
const body: Block = { a: 0.53, b: 0.5, c: 0.45, n: 3.3, crown: 1.8 };

const joints: HeroModel['joints'] = {
  hornL: [-0.39, 0.32, -0.17],
  hornR: [0.4, 0.32, -0.17],
  handL: [-0.5, -0.05, -0.12],
  handR: [0.5, -0.06, -0.12],
  eye: [0.24, 0.005, 0.42],
  mouth: [0, -0.27, 0.42],
  gem: [0.032, 0.28, 0.4]
};

const EYE = drawn([
  [0.09, 0], [0.12, 0.035], [0.2, 0.06], [0.36, 0.09], [0.4, 0.075], [0.39, -0.035], [0.35, -0.05], [0.23, -0.05], [0.16, -0.07], [0.105, -0.035]
], 0.06);

export const createLovu = (): HeroModel => {
  const toy = new ToyBuilder();
  const parts = { body, joints };

  // Red from the lower left, sun from the upper right: his signature.
  toy.facesLens = true;
  hangFrom(toy, parts, 'body');
  toy.block(body, 8, washed('#e0482c', '#ffa51a', '#ffc645', (p) => 0.42 + p.x * 0.66 + p.y * 0.82));

  const hornPaint = (t: number, theta: number) => mixInk('#93a00c', '#e6ec14', t * 0.9 + 0.35 + Math.cos(theta) * 0.35);
  toy.glow = 1;
  hangFrom(toy, parts, 'hornL');
  horn(toy, [at(-0.38, 0.23, -0.17), at(-0.56, 0.45, -0.17), at(-0.4, 0.69, -0.12)], 0.15, hornPaint);
  hangFrom(toy, parts, 'hornR');
  horn(toy, [at(0.39, 0.24, -0.17), at(0.54, 0.42, -0.17), at(0.395, 0.61, -0.12)], 0.13, hornPaint);
  toy.glow = 0;

  // Two mitts that hang like paddles.
  const mitt = (name: 'handL' | 'handR', side: 1 | -1) => {
    hangFrom(toy, parts, name);
    const [x, y, z] = joints[name];
    knob(
      toy,
      at(x - side * 0.02, y + 0.02, z),
      at(x + side * 0.17, y - 0.27, z),
      [0.05, 0.078, 0.1, 0.113, 0.113, 0.096, 0.06],
      (t, theta) => mixInk('#ffb63a', '#e8581f', t * 0.95 - 0.05 + Math.cos(theta) * side * 0.12),
      8
    );
  };
  mitt('handL', -1);
  mitt('handR', 1);

  hangFrom(toy, parts, 'gem');
  browGem(toy, body, [0.032, 0.28], 0.056, 0.115, 0.066);

  hangFrom(toy, parts, 'body');
  // Two strokes, each gone over twice, as he does it.
  toy.stroke(body, [[-0.402, 0.085], [-0.21, 0.02], [-0.045, -0.062]], swell(0.0125));
  toy.stroke(body, [[-0.33, 0.042], [-0.21, 0.002], [-0.115, -0.066]], swell(0.008));
  toy.stroke(body, [[-0.035, 0.108], [-0.2, 0.01], [-0.37, -0.08]], swell(0.0125));
  toy.stroke(body, [[-0.105, 0.092], [-0.2, 0.03], [-0.3, -0.066]], swell(0.008));

  hangFrom(toy, parts, 'mouth');
  toy.stroke(body, [[-0.35, -0.287], [-0.27, -0.262], [0, -0.257], [0.22, -0.264], [0.3, -0.267], [0.385, -0.283]], (t) => 0.004 + 0.0095 * Math.min(1, t * 8, (1 - t) * 8));
  toy.sticker(body, [[0.235, -0.262], [0.274, -0.222], [0.314, -0.182], [0.343, -0.229], [0.372, -0.276]], shaded({ x: 0.3, y: -0.24 }, 0.07), { lift: 0.032 });

  hangFrom(toy, parts, 'eye');
  toy.sticker(body, EYE, canLight(toy, shaded({ x: 0.26, y: 0.01 }, 0.15)), { lift: 0.03 });

  const light = (bone: number) => ({ bone, colour: '#7dff2c', strength: 0.3 });
  return { builder: toy, body, joints, size: 1.5 / 1.19, lights: [BONE.eye, BONE.gem, BONE.hornL, BONE.hornR].map(light) };
};
