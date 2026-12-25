import { Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { trackPose } from '../core/trackSpace';
import { standOnTrack } from './standOnTrack';

describe('standing on the track', () => {
  it('is the pose of the track itself', () => {
    const object = new Object3D();
    for (const [angle, height, lateral] of [[0, 0, 0], [1.3, 0.8, 0], [4, 0.2, 1.1], [-2, 1.4, -0.7]]) {
      const pose = trackPose(angle, height, lateral);
      standOnTrack(object, angle, height, lateral);
      expect(object.position.distanceTo(new Vector3(...pose.position))).toBeLessThan(1e-9);
      expect(new Vector3(1, 0, 0).applyQuaternion(object.quaternion).distanceTo(new Vector3(...pose.forward))).toBeLessThan(1e-6);
      expect(new Vector3(0, 1, 0).applyQuaternion(object.quaternion).distanceTo(new Vector3(...pose.up))).toBeLessThan(1e-6);
    }
  });
});
