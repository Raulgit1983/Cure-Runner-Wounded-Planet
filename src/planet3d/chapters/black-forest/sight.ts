import { Frustum, Matrix4, Sphere, Vector3, type PerspectiveCamera } from 'three';
import { PLANET_RADIUS } from '../../content/worldConfig';

/**
 * Which things can be seen right now: inside the picture and not behind the
 * curve of the ground. Allocates nothing; asked for every plant, every picture.
 */
export interface Sight {
  aim(camera: PerspectiveCamera): void;
  /** `x, y, z`: middle of the thing in the world; `reach`: its radius. */
  sees(x: number, y: number, z: number, reach: number): boolean;
}

export const createSight = (): Sight => {
  const frustum = new Frustum();
  const matrix = new Matrix4();
  const ball = new Sphere();
  const eye = new Vector3();
  let eyeHeight = 1;
  let horizon = 0;
  return {
    aim(camera) {
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      eye.copy(camera.position);
      eyeHeight = eye.length();
      horizon = Math.acos(Math.min(1, PLANET_RADIUS / eyeHeight));
    },
    sees(x, y, z, reach) {
      ball.center.set(x, y, z);
      ball.radius = reach;
      if (!frustum.intersectsSphere(ball)) return false;
      const height = ball.center.length();
      const between = Math.acos(Math.min(1, Math.max(-1, ball.center.dot(eye) / (height * eyeHeight))));
      const top = height + reach;
      // The angle at which its highest point goes under the horizon, and its own width.
      return between < horizon + Math.acos(Math.min(1, PLANET_RADIUS / Math.max(PLANET_RADIUS, top))) + reach / height;
    }
  };
};
