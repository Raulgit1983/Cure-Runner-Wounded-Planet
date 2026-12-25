import { Sphere, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PLANET_RADIUS } from '../content/worldConfig';
import { hiddenByBall } from './farSide';
import { createHorizon } from './horizon';

describe('what the curve of the ground hides', () => {
  it('never hides a thing of which any point can be seen', () => {
    const horizon = createHorizon(0);
    const eye = new Vector3();
    const point = new Vector3();
    const ball = new Sphere(undefined, 0.6);
    let hidden = 0;
    for (const distance of [PLANET_RADIUS + 3, 40, 90]) {
      eye.set(0, distance, 0);
      horizon.from(eye);
      for (let angle = 0; angle <= Math.PI; angle += 0.01) {
        const reach = ball.radius;
        const middle = PLANET_RADIUS + 0.4;
        const [x, y] = [Math.sin(angle) * middle, Math.cos(angle) * middle];
        ball.center.set(x, y, 0);
        if (!horizon.hides(ball)) continue;
        hidden += 1;
        for (let turn = 0; turn < Math.PI * 2; turn += 0.1) {
          point.set(x + Math.cos(turn) * reach, y + Math.sin(turn) * reach, 0);
          // What lies under the ground does not count.
          if (point.length() <= PLANET_RADIUS) continue;
          expect(hiddenByBall(eye, point.x, point.y, point.z, PLANET_RADIUS)).toBe(true);
        }
      }
    }
    // And it is worth asking: about a third of the way round is hidden.
    expect(hidden).toBeGreaterThan(250);
  });
});
