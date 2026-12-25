import { Frustum, Matrix4, Vector3, type PerspectiveCamera, type Sphere } from 'three';
import { createHorizon } from '../../camera/horizon';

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

/** The valleys of the forest, a little more than their depth. */
const SINKS = 0.1;

export const createSight = (): Sight => {
  const frustum = new Frustum();
  const matrix = new Matrix4();
  const back = new Matrix4();
  const eye = new Vector3();
  const horizon = createHorizon(SINKS);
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
