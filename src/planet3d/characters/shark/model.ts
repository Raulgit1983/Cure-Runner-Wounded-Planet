import { Color, Matrix4, Object3D, Vector3 } from 'three';
import type { Kit } from '../../contracts';
import { createToy, type Point, type ToyBuilder } from '../../render/toy';
import { addFin, createPen, oval, paintBody, PaperBuilder, sheetAt, type Border, type Sheet } from './skin';

/**
 * Tiburoncín as Mateo has him: a fat drop of a body, enormous eyes at the sides
 * of the head, a laugh as wide as his face. Nose to +z, one unit = one unit.
 */
const BLUE = '#69b4d2';
const WHITE = '#fbfcf4';
const LILAC = '#adb7df';
const DARK = '#150112';
const MOUTH = '#2a0820';
const TONGUE = '#f98f90';
const BLUSH = '#f9a5a0';
const SHINE = '#fefffb';

const at = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Blue comes down between the eyes like a hood; the snout under it is white. */
const hood: Border = (p) => {
  const snout = p.z > 0 ? 0.16 * Math.exp(-((p.x / 0.215) ** 4)) : 0;
  // Behind the gills the blue dips, then runs up over the tail.
  return p.y - 0.075 - snout + 0.12 * Math.exp(-(((p.z + 0.38) / 0.24) ** 2));
};
/** The shaded belly, highest in the middle of his side. */
const belly: Border = (p) => p.y + 0.285 - 0.06 * Math.max(0, -p.z);

export interface SharkRig {
  readonly root: Object3D;
  readonly body: Object3D;
  readonly stalk: Object3D;
  readonly tail: Object3D;
  readonly dorsal: Object3D;
  /** His right and his left: seen from the front, left and right. */
  readonly flippers: readonly [Object3D, Object3D];
  readonly heels: Object3D;
  /** Two drawings of one mouth; only one of them is shown. */
  readonly laugh: Object3D;
  readonly bite: Object3D;
  readonly eyes: readonly [Object3D, Object3D];
  /** In the order of the vertices' pivots. */
  readonly bones: readonly Object3D[];
}

const pivot = (parent: Object3D | null, position = at(0, 0, 0)) => {
  const node = new Object3D();
  node.position.copy(position);
  parent?.add(node);
  return node;
};
/** A pivot lying on the skin: its y runs up the face, so a blink is a scale. */
const pivotOn = (parent: Object3D, sheet: Sheet) => {
  const node = pivot(parent, sheet.at);
  node.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(sheet.across, sheet.up, sheet.facing));
  node.updateMatrix();
  return node;
};

/** Round piece between body and tail, blue above and lilac below. */
const addStalk = (builder: ToyBuilder) => {
  const sides = 8;
  const rings: ReadonlyArray<readonly [number, number, number]> = [[0.16, 0.235, 0], [-0.04, 0.2, 0.01], [-0.2, 0.135, 0.025], [-0.36, 0.085, 0.03]];
  const angle = (k: number) => ((k + 0.5) / sides) * Math.PI * 2;
  for (let k = 0; k < sides; k += 1) {
    const middle = Math.sin((angle(k) + angle(k + 1)) / 2);
    const colour = new Color(middle > -0.3 ? BLUE : LILAC);
    const strip = rings.map(([z, r, lift]) =>
      [k, k + 1].map((side) => {
        const out = at(Math.cos(angle(side)), Math.sin(angle(side)), 0);
        return builder.vertex(at(out.x * r * 0.85, out.y * r + lift, z), out, colour, [z, side / sides]);
      })
    );
    for (let i = 0; i < rings.length - 1; i += 1) {
      const [a, b] = strip[i];
      const [c, d] = strip[i + 1];
      builder.triangle(a, c, b);
      builder.triangle(b, c, d);
    }
  }
};

/** A fin's own frame: `out` away from the body, `flat` its broad side, nose as near +z as it goes. */
const finFrame = (position: Vector3, out: Vector3, flat: Vector3) => {
  const y = out.clone().normalize();
  const x = flat.clone().addScaledVector(y, -flat.dot(y)).normalize();
  return new Matrix4().makeBasis(x, y, x.clone().cross(y)).setPosition(position);
};

const drawEye = (builder: PaperBuilder, sheet: Sheet, into: Matrix4, side: number) => {
  const pen = createPen(builder, sheet, into);
  // As he draws it: a line round it, a lilac shade under the lid, white that
  // shows towards the nose, a great dark pupil and three lights.
  pen.shape(oval(0, 0.004, 0.121, 0.143, 16), DARK, 0.014);
  pen.shape(oval(0, 0, 0.106, 0.126, 16), LILAC, 0.022);
  pen.shape(oval(side * -0.004, -0.016, 0.1, 0.108, 16), WHITE, 0.028);
  pen.shape(oval(side * 0.01, -0.006, 0.086, 0.103, 16), DARK, 0.036);
  pen.shape(oval(side * 0.012 - 0.026, 0.04, 0.033, 0.036, 9), SHINE, 0.044);
  pen.shape(oval(side * 0.012 - 0.008, -0.06, 0.018, 0.017, 7), SHINE, 0.044);
  pen.shape(oval(side * 0.012 + 0.04, 0.026, 0.012, 0.013, 6), SHINE, 0.044);
};

/** Height of the upper lip: a small hill under the nose, then up into both cheeks. */
const lip = (x: number) => 0.05 - 0.09 * Math.min(0.1, Math.abs(x)) + 0.4 * Math.max(0, Math.abs(x) - 0.1) + 0.55 * Math.max(0, Math.abs(x) - 0.19);
/** The laugh: corners high, the upper lip waves like his, the chin is a deep bowl. */
const LAUGH: readonly Point[] = [
  ...([[-0.262, 0.145], [-0.268, 0.05], [-0.243, -0.055], [-0.19, -0.15], [-0.11, -0.215], [0, -0.238], [0.11, -0.215], [0.19, -0.15], [0.243, -0.055], [0.268, 0.05], [0.262, 0.145]] as const),
  ...[0.225, 0.18, 0.1, 0, -0.1, -0.18, -0.225].map((x): Point => [x, lip(x)])
];
/** Milk teeth: short, wide, with a round end. */
const tooth = (x: number, half: number, long: number): Point[] =>
  [[-1, 0], [-0.62, 0.62], [-0.2, 1], [0.2, 1], [0.62, 0.62], [1, 0]].map(([across, down]) => [x + across * half, lip(x + across * half) - down * long]);

const drawFace = (builder: PaperBuilder, sheet: Sheet, laugh: Matrix4, bite: Matrix4, bones: { body: number; laugh: number; bite: number }) => {
  builder.bone = bones.laugh;
  const open = createPen(builder, sheet, laugh);
  open.shape(LAUGH, MOUTH, 0.02, 0.018, [0, -0.12]);
  open.shape([[-0.15, -0.178], [-0.085, -0.216], [0, -0.229], [0.085, -0.216], [0.15, -0.178], [0.135, -0.1], [0.055, -0.06], [-0.035, -0.064], [-0.125, -0.108]], TONGUE, 0.028);
  for (const [x, half, long] of [[-0.19, 0.03, 0.036], [-0.1, 0.05, 0.066], [0.004, 0.044, 0.05], [0.104, 0.05, 0.066], [0.192, 0.03, 0.036]]) {
    open.shape(tooth(x, half, long), WHITE, 0.034, 0.009);
  }
  // Two below, half hidden by the tongue in his drawing.
  for (const side of [-1, 1]) {
    const [x, y] = [side * 0.124, -0.176];
    open.shape([[x - 0.036, y - side * 0.016], [x + 0.036, y + side * 0.016], [x + 0.008, y + 0.05], [x - 0.012, y + 0.05]], WHITE, 0.034, 0.008);
  }

  // The same mouth shut on the air: a grin of teeth.
  builder.bone = bones.bite;
  const shut = createPen(builder, sheet, bite);
  shut.shape([[-0.255, 0.135], [-0.215, 0.0], [-0.085, -0.07], [0.085, -0.07], [0.215, 0.0], [0.255, 0.135], [0.13, 0.05], [0, 0.044], [-0.13, 0.05]], WHITE, 0.02, 0.018, [0, -0.035]);
  shut.line([[-0.235, 0.085], [-0.19, 0.012], [-0.13, 0.018], [-0.065, -0.036], [0, 0.0], [0.065, -0.036], [0.13, 0.018], [0.19, 0.012], [0.235, 0.085]], () => 0.009, DARK, 0.029);

  builder.bone = bones.body;
  const face = createPen(builder, sheet);
  for (const side of [-1, 1]) {
    // The corner of a smile, a nostril, and a brow like a thumb print.
    face.line([[side * 0.244, 0.132], [side * 0.27, 0.162], [side * 0.3, 0.156]], (t) => 0.015 - 0.009 * t, DARK, 0.022);
    face.shape(oval(side * 0.07, 0.215, 0.028, 0.016, 6, side * -0.5), DARK, 0.012);
  }
};


const createRig = (mouth: Sheet, eyes: readonly [Sheet, Sheet]): SharkRig => {
  const root = pivot(null);
  const body = pivot(root);
  const stalk = pivot(body, at(0, 0.05, -0.5));
  const tail = pivot(stalk, at(0, 0.03, -0.33));
  const dorsal = pivot(body, at(0, 0.34, -0.14));
  const flippers = [pivot(body, at(-0.36, -0.12, 0.02)), pivot(body, at(0.36, -0.12, 0.02))] as const;
  const heels = pivot(body, at(0, -0.31, -0.2));
  const laugh = pivotOn(body, mouth);
  const bite = pivotOn(body, mouth);
  const lids = [pivotOn(body, eyes[0]), pivotOn(body, eyes[1])] as const;
  return {
    root, body, stalk, tail, dorsal, flippers, heels, laugh, bite, eyes: lids,
    bones: [root, body, stalk, tail, dorsal, ...flippers, heels, laugh, bite, ...lids]
  };
};

/** Builds him once: one buffer, two draws, twelve pivots to move. */
export const createSharkModel = (kit: Kit) => {
  const mouth = sheetAt(at(0, -0.2, 1));
  const eyes = [sheetAt(at(-0.72, 0.4, 1)), sheetAt(at(0.72, 0.4, 1))] as const;
  const rig = createRig(mouth, eyes);
  const builder = new PaperBuilder();
  const hang = (node: Object3D) => {
    builder.bone = rig.bones.indexOf(node);
  };

  hang(rig.body);
  paintBody(builder, kit.detail === 'light' ? 5 : 8, [hood, belly], [BLUE, WHITE, LILAC]);
  drawFace(builder, mouth, rig.laugh.matrix, rig.bite.matrix, {
    body: rig.bones.indexOf(rig.body),
    laugh: rig.bones.indexOf(rig.laugh),
    bite: rig.bones.indexOf(rig.bite)
  });
  eyes.forEach((sheet, i) => {
    const side = i ? 1 : -1;
    hang(rig.eyes[i]);
    drawEye(builder, sheet, rig.eyes[i].matrix, side);
    hang(rig.body);
    const pen = createPen(builder, sheet);
    pen.shape(oval(side * -0.05, 0.2, 0.034, 0.022, 7, side * -0.45), DARK, 0.012);
    // Blush with its three pencil ticks, and the gills behind it.
    pen.shape(oval(side * 0.02, -0.185, 0.062, 0.038, 9), BLUSH, 0.01);
    for (const x of [-0.026, 0, 0.026]) pen.line([[side * 0.02 + x + 0.004, -0.168], [side * 0.02 + x - 0.004, -0.2]], () => 0.005, DARK, 0.017);
    const flank = createPen(builder, sheetAt(at(side, 0.02, -0.02)));
    for (const [x, half] of [[0.09, 0.115], [0, 0.12], [-0.085, 0.095]]) {
      const toNose = side > 0 ? -x : x;
      flank.line(
        [-1, -0.4, 0.3, 1].map((t): Point => [toNose - side * 0.035 * t * t, t * half + 0.01]),
        (t) => 0.004 + 0.013 * Math.sin(Math.PI * Math.min(1, t + 0.12)),
        DARK,
        0.007
      );
    }
  });

  hang(rig.body);
  // Light on his forehead, as in the drawing.
  createPen(builder, sheetAt(at(-0.42, 0.95, 0.75))).line([[-0.11, -0.05], [-0.05, 0.015], [0.03, 0.04], [0.1, 0.035]], (t) => 0.004 + 0.018 * Math.sin(Math.PI * t), SHINE, 0.006);
  hang(rig.stalk);
  addStalk(builder);
  hang(rig.tail);
  addFin(builder, {
    lead: [[0.13, -0.04], [0.09, 0.14], [0, 0.32], [-0.13, 0.48], [-0.3, 0.6], [-0.35, 0.61]],
    trail: [[-0.13, -0.02], [-0.19, 0.11], [-0.26, 0.25], [-0.32, 0.4], [-0.37, 0.54], [-0.37, 0.59]],
    thick: 0.045, edge: WHITE, blade: BLUE
  });
  addFin(
    builder,
    {
      lead: [[0.12, -0.04], [0.02, 0.12], [-0.11, 0.24], [-0.26, 0.33]],
      trail: [[-0.13, -0.02], [-0.17, 0.09], [-0.22, 0.2], [-0.28, 0.32]],
      thick: 0.04, edge: LILAC, blade: LILAC
    },
    new Matrix4().makeRotationZ(Math.PI)
  );
  hang(rig.dorsal);
  addFin(builder, {
    lead: [[0.22, -0.04], [0.18, 0.08], [0.11, 0.19], [0.01, 0.285], [-0.11, 0.35], [-0.23, 0.372]],
    trail: [[-0.2, -0.04], [-0.17, 0.04], [-0.165, 0.12], [-0.185, 0.2], [-0.225, 0.28], [-0.262, 0.345]],
    thick: 0.06, edge: WHITE, blade: BLUE
  });
  [-1, 1].forEach((side, i) => {
    hang(rig.flippers[i]);
    // Blue above with a white front edge, pale below. The front edge bends all the way back to a soft tip.
    const flipper = { lead: [[0.14, -0.05], [0.17, 0.07], [0.165, 0.18], [0.12, 0.28], [0.04, 0.36], [-0.055, 0.41], [-0.14, 0.42]], trail: [[-0.14, -0.05], [-0.15, 0.05], [-0.16, 0.14], [-0.175, 0.22], [-0.185, 0.3], [-0.18, 0.37], [-0.16, 0.412]], thick: 0.055, edge: WHITE } as const;
    addFin(
      builder,
      { ...flipper, blade: side > 0 ? BLUE : LILAC, under: side > 0 ? LILAC : BLUE },
      finFrame(at(0, 0, 0), at(side, -0.5, -0.25), at(side * 0.4, 0.8, 0.6).multiplyScalar(side))
    );
    hang(rig.heels);
    addFin(
      builder,
      { lead: [[0.1, -0.04], [0.115, 0.05], [0.09, 0.13], [0.03, 0.195], [-0.05, 0.225]], trail: [[-0.1, -0.04], [-0.11, 0.04], [-0.118, 0.11], [-0.11, 0.17], [-0.08, 0.215]], thick: 0.04, edge: BLUE, blade: LILAC },
      finFrame(at(side * 0.17, 0, 0), at(side * 0.45, -1, -0.25), at(side, 0.4, 0).multiplyScalar(side))
    );
  });

  const toy = createToy(kit, builder, { bones: rig.bones, thickness: 0.014, marks: 1.1 });
  toy.glow = 0.07;
  return { rig, toy, triangles: builder.triangles };
};
