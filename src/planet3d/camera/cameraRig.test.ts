import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createCameraRig, INTRO_SECONDS } from './cameraRig';

describe('the way out of the camera', () => {
  // What the far side leaves out is judged from there: a place that is not on
  // the way is a hole in the ground when the camera does pass it.
  it.each([
    ['the run', 0, 0],
    ['the last stretch', 0, 1],
    ['the entry card', 1, 0]
  ])('starts where %s has it', (_, entry, approach) => {
    const rig = createCameraRig();
    const out = new Vector3();
    for (const [width, height] of [[390, 844], [844, 390]]) {
      rig.resize(width, height);
      rig.entry = entry;
      rig.approach = approach;
      rig.introTime = INTRO_SECONDS;
      rig.update(0, 0, 0, 0, true);
      expect(rig.onTheWay(0, out).distanceTo(rig.camera.position)).toBeLessThan(0.1);
    }
  });
});
