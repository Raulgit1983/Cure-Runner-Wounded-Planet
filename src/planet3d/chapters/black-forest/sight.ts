import { Frustum, Matrix4, Sphere, type PerspectiveCamera } from 'three';
import { createHorizon } from '../../camera/horizon';

/**
 * Which things can be seen right now: inside the picture and not behind the
 * curve of the ground. Allocates nothing; asked for every plant, every picture.
 */
export interface Sight {
  aim(camera: PerspectiveCamera): void;
  /** `x, y, z`: middle of the thing in the world; `reach`: its radius. */
  sees(x: number, y: number, z: number, reach: number): boolean;
}

/** The valleys of the forest, a little more than their depth. */
const SINKS = 0.1;

export const createSight = (): Sight => {
  const frustum = new Frustum();
  const matrix = new Matrix4();
  const ball = new Sphere();
  const horizon = createHorizon(SINKS);
  return {
    aim(camera) {
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      horizon.from(camera.position);
    },
    sees(x, y, z, reach) {
      ball.center.set(x, y, z);
      ball.radius = reach;
      return frustum.intersectsSphere(ball) && !horizon.hides(x, y, z, reach);
    }
  };
};
