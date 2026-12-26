import { Frustum, Matrix4, Vector3, type PerspectiveCamera, type Sphere } from 'three';
import { createHorizon } from './horizon';

/**
 * Which things can be seen right now: inside the picture and not behind the
 * curve of the ground. Allocates nothing; asked for every plant, every picture.
 */
export interface Sight {
  /** `frame`: what the things stand on, if they turn with it. */
  aim(camera: PerspectiveCamera, frame?: Matrix4): void;
  /** The ball around the thing, in the world or in that frame. */
  sees(ball: Sphere): boolean;
}

/** `sinks`: how far under its radius the ground lies at its lowest. */
export const createSight = (sinks: number): Sight => {
  const frustum = new Frustum();
  const matrix = new Matrix4();
  const back = new Matrix4();
  const eye = new Vector3();
  const horizon = createHorizon(sinks);
  return {
    aim(camera, frame) {
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      eye.copy(camera.position);
      if (frame) {
        matrix.multiply(frame);
        eye.applyMatrix4(back.copy(frame).invert());
      }
      frustum.setFromProjectionMatrix(matrix);
      horizon.from(eye);
    },
    sees: (ball) => frustum.intersectsSphere(ball) && !horizon.hides(ball)
  };
};
