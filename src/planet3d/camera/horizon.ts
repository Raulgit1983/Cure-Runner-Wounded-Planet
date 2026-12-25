import { Vector3 } from 'three';
import { PLANET_RADIUS } from '../content/worldConfig';

/**
 * What the curve of the ground hides, asked for every plant in every picture:
 * a ball around the thing stays wholly under the line of sight that touches
 * the ground, or some of it can be seen. Allocates nothing.
 */
export interface Horizon {
  /** From here on, seen from this point. */
  from(eye: Vector3): void;
  /** `x, y, z`: middle of the thing in the world; `reach`: its radius. */
  hides(x: number, y: number, z: number, reach: number): boolean;
}

/** `sinks`: how far under its radius the ground lies at its lowest. */
export const createHorizon = (sinks: number): Horizon => {
  const eye = new Vector3();
  const ground = PLANET_RADIUS - sinks;
  let eyeHeight = ground;
  let touches = 0;
  return {
    from(point) {
      eye.copy(point);
      eyeHeight = eye.length();
      touches = Math.acos(Math.min(1, ground / eyeHeight));
    },
    hides(x, y, z, reach) {
      const height = Math.sqrt(x * x + y * y + z * z);
      const between = Math.acos(Math.min(1, Math.max(-1, (x * eye.x + y * eye.y + z * eye.z) / (height * eyeHeight))));
      return between > touches + Math.acos(Math.min(1, Math.max(-1, (ground - reach) / height)));
    }
  };
};
