import { Vector3 } from 'three';
import { PLANET_RADIUS } from '../content/worldConfig';
import type { Vec3 } from './planetLayout';

/** Helpers for drawing on a sphere with a local flat frame. */
export const toVector = (direction: Vec3) => new Vector3(direction[0], direction[1], direction[2]);

export interface TangentFrame {
  up: Vector3;
  east: Vector3;
  north: Vector3;
}

export const tangentFrame = (direction: Vector3, turn = 0): TangentFrame => {
  const up = direction.clone().normalize();
  const reference = Math.abs(up.z) > 0.9 ? new Vector3(0, 1, 0) : new Vector3(0, 0, 1);
  const side = new Vector3().crossVectors(reference, up).normalize();
  const other = new Vector3().crossVectors(up, side).normalize();
  return {
    up,
    east: side.clone().multiplyScalar(Math.cos(turn)).addScaledVector(other, Math.sin(turn)),
    north: other.clone().multiplyScalar(Math.cos(turn)).addScaledVector(side, -Math.sin(turn))
  };
};

/** Wraps a flat offset (in ground units) around the sphere from a frame. */
export const wrap = (frame: TangentFrame, x: number, y: number, height = 0) => {
  const distance = Math.hypot(x, y);
  const angle = distance / PLANET_RADIUS;
  const direction = frame.up.clone().multiplyScalar(Math.cos(angle));
  if (distance > 1e-6) {
    direction.addScaledVector(frame.east, (Math.sin(angle) * x) / distance);
    direction.addScaledVector(frame.north, (Math.sin(angle) * y) / distance);
  }
  return direction.multiplyScalar(PLANET_RADIUS + height);
};

export const slerpDirections = (a: Vector3, b: Vector3, t: number) => {
  const angle = a.angleTo(b);
  if (angle < 1e-5) return a.clone();
  return a
    .clone()
    .multiplyScalar(Math.sin((1 - t) * angle) / Math.sin(angle))
    .addScaledVector(b, Math.sin(t * angle) / Math.sin(angle));
};
