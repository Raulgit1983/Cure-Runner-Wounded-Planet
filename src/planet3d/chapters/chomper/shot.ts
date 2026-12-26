import { PLANET_RADIUS } from '../../content/worldConfig';
import type { CameraShot } from '../../contracts';

/** More from the side than the run, so the distance ahead can be judged. */
export const SHOT: CameraShot = {
  portrait: { position: [-3.0, PLANET_RADIUS + 3.0, 13.6], target: [1.6, PLANET_RADIUS + 2.05, 0], fov: 45 },
  landscape: { position: [-2.4, PLANET_RADIUS + 3.4, 13.2], target: [1.6, PLANET_RADIUS + 3, 0], fov: 34 }
};
