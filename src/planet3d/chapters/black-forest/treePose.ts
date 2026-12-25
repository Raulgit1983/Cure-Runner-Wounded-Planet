import { Matrix4, Vector3 } from 'three';
import { PLANET_RADIUS } from '../../content/worldConfig';
import { smoothstep } from '../../core/random';

/**
 * How a tree stands. On a small round world a tree beside the path would lie
 * down towards the horizon; these ones pull themselves upright while they can
 * be seen, and turn their face to us, as curious things do. In the shots of the
 * whole world (`away` = 1) they stand straight out of the ground.
 */
const UPRIGHT = 0.74;
/** Still beyond the curve, a tall one stands on its toes, so its face is seen in time. */
const TIPTOE = 1.35;

const radial = new Vector3();
const up = new Vector3();
const face = new Vector3();
const side = new Vector3();
const base = new Vector3();

/** `ahead`: radians from the hero, along the path. The result is in the world. */
export const poseTree = (
  out: Matrix4,
  ahead: number,
  latitude: number,
  size: number,
  turn: number,
  camera: Vector3,
  away: number,
  sink: number,
  tall: boolean
) => {
  radial.set(Math.sin(ahead) * Math.cos(latitude), Math.cos(ahead) * Math.cos(latitude), Math.sin(latitude));
  up.copy(radial).multiplyScalar(1 - UPRIGHT * (1 - away));
  up.y += UPRIGHT * (1 - away);
  up.normalize();
  base.copy(radial).multiplyScalar(PLANET_RADIUS - sink);
  if (tall) base.y += TIPTOE * (1 - away) * smoothstep(0.02, 0.5, ahead);
  face.copy(camera).sub(base);
  face.addScaledVector(up, -face.dot(up)).normalize();
  side.crossVectors(up, face);
  // A little off, each its own way, so they are not a row of cut-outs.
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  face.multiplyScalar(cos).addScaledVector(side, sin);
  side.crossVectors(up, face);
  out.makeBasis(side.multiplyScalar(size), up.multiplyScalar(size), face.multiplyScalar(size)).setPosition(base);
  return out;
};

/** -PI..PI */
export const wrapAngle = (angle: number) => {
  const lap = Math.PI * 2;
  const turned = (((angle + Math.PI) % lap) + lap) % lap;
  return turned - Math.PI;
};
