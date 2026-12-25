import { Matrix4, Vector3, type Object3D } from 'three';
import { PLANET_RADIUS } from '../content/worldConfig';

const forward = new Vector3();
const up = new Vector3();
const side = new Vector3();
const turned = new Matrix4();

/**
 * Stands an object on the running track, looking the way the hero runs: the
 * same place as `trackPose`. Asked for many things in every picture, so it
 * makes nothing.
 */
export const standOnTrack = (object: Object3D, angle: number, height: number, lateral: number) => {
  const latitude = lateral / PLANET_RADIUS;
  up.set(Math.sin(angle) * Math.cos(latitude), Math.cos(angle) * Math.cos(latitude), Math.sin(latitude));
  forward.set(Math.cos(angle), -Math.sin(angle), 0);
  side.crossVectors(forward, up);
  object.position.copy(up).multiplyScalar(PLANET_RADIUS + height);
  object.quaternion.setFromRotationMatrix(turned.makeBasis(forward, up, side));
};
