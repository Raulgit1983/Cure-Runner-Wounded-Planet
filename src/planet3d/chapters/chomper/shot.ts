import { PLANET_RADIUS } from '../../content/worldConfig';
import type { CameraShot } from '../../contracts';

/** More from the side than the run, so the distance ahead can be judged. */
export const SHOT: CameraShot = {
  portrait: { position: [-2.8, PLANET_RADIUS + 3.4, 14.4], target: [1.85, PLANET_RADIUS + 2.7, 0], fov: 45 },
  landscape: { position: [-2.4, PLANET_RADIUS + 3.4, 13.2], target: [1.1, PLANET_RADIUS + 3, 0], fov: 34 }
};
