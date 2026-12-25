import { BoxGeometry, Group, InstancedMesh, Mesh, SphereGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PLANET_RADIUS } from '../content/worldConfig';
import { createFarSide, hiddenByBall } from './farSide';

const eye = new Vector3(0, 0, 60);

describe('the far side of a world', () => {
  it('hides what stands behind the ball and nothing else', () => {
    expect(hiddenByBall(eye, 0, 0, 10, 9.75)).toBe(false);
    expect(hiddenByBall(eye, 0, 0, -10, 9.75)).toBe(true);
    // The tip of a root that sticks out beyond the edge.
    expect(hiddenByBall(eye, 0, 16, -4, 9.75)).toBe(false);
  });

  it('leaves out about half of a ball and gives everything back', () => {
    const ground = new Group();
    const full = new SphereGeometry(PLANET_RADIUS, 64, 48);
    const body = new Mesh(full);
    const ink = new Mesh(full);
    const small = new Mesh(new BoxGeometry());
    const many = new InstancedMesh(full, undefined, 2);
    ground.add(body, ink, small, many);
    ground.updateMatrixWorld();
    const far = createFarSide();
    far.update(ground, 'out', [eye]);
    expect(body.geometry).not.toBe(full);
    expect(ink.geometry).toBe(body.geometry);
    expect(many.geometry).toBe(full);
    const share = body.geometry.drawRange.count / (full.index?.count ?? 1);
    expect(share).toBeGreaterThan(0.45);
    expect(share).toBeLessThan(0.65);
    far.update(ground, 'none', []);
    expect(body.geometry).toBe(full);
    expect(ink.geometry).toBe(full);
    far.clear();
  });

  it('follows a world that has turned since it was last drawn', () => {
    const ground = new Group();
    const full = new SphereGeometry(PLANET_RADIUS, 64, 48);
    const body = new Mesh(full);
    ground.add(body);
    ground.updateMatrixWorld();
    ground.rotation.x = Math.PI / 2;
    const far = createFarSide();
    far.update(ground, 'out', [eye]);
    // Turned a quarter, the pole of the sphere is what looks at the lens.
    const { position } = full.attributes;
    const { index, drawRange } = body.geometry;
    const at = new Vector3();
    let deepest = Infinity;
    for (let i = 0; i < drawRange.count; i += 1) deepest = Math.min(deepest, at.fromBufferAttribute(position, index?.getX(i) ?? 0).y);
    expect(deepest).toBeGreaterThan(-4);
    far.clear();
  });

  it('draws everything again before the camera takes another way', () => {
    const ground = new Group();
    const full = new SphereGeometry(PLANET_RADIUS, 64, 48);
    const [one, two] = [new Mesh(full), new Mesh(full.clone())];
    ground.add(one, two);
    ground.updateMatrixWorld();
    const far = createFarSide();
    for (let i = 0; i < 3; i += 1) far.update(ground, 'out', [eye]);
    expect(two.geometry.drawRange.count).toBeLessThan(full.index?.count ?? 0);
    // One mesh per picture: the second one waits, whole.
    far.update(ground, 'opening', [eye]);
    expect(two.geometry.drawRange.count).toBe(Infinity);
    far.clear();
  });
});
