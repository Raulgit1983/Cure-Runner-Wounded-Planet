import { BEAT_ANGLE, PLANET_RADIUS } from '../content/worldConfig';

/**
 * Where things sit on the running track, as plain numbers (no three).
 *
 * The track is the great circle in the XY plane. `angle` is measured on the
 * planet itself, in radians, growing in the direction the hero runs. The hero
 * is always at the world's top; he stands on angle `travel`, and the planet's
 * node is rotated by `+travel` about Z. Anything parented to that node and
 * placed at `travel + ahead` arrives under him after running `ahead`.
 */
export interface TrackPose {
  position: [number, number, number];
  /** Unit vector away from the planet. */
  up: [number, number, number];
  /** Unit vector in the running direction. */
  forward: [number, number, number];
}

export const beatToAngle = (beat: number) => beat * BEAT_ANGLE;
export const arcToAngle = (arc: number) => arc / PLANET_RADIUS;

/**
 * Pose in the planet's own frame. `lateral` is measured along the ground:
 * positive is towards the camera, negative towards the horizon.
 */
export const trackPose = (angle: number, height = 0, lateral = 0): TrackPose => {
  const latitude = lateral / PLANET_RADIUS;
  const radius = PLANET_RADIUS + height;
  const up: [number, number, number] = [
    Math.sin(angle) * Math.cos(latitude),
    Math.cos(angle) * Math.cos(latitude),
    Math.sin(latitude)
  ];
  return {
    position: [up[0] * radius, up[1] * radius, up[2] * radius],
    up,
    forward: [Math.cos(angle), -Math.sin(angle), 0]
  };
};

/** The same point in the world once the planet has turned by `travel`. */
export const trackPoseInWorld = (angle: number, travel: number, height = 0, lateral = 0) =>
  trackPose(angle - travel, height, lateral);
