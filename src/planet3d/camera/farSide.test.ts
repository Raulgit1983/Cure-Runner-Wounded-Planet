import { BackSide, BoxGeometry, CylinderGeometry, DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PLANET_RADIUS } from '../content/worldConfig';
import { windowed } from '../render/arcWindow';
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
    const far = createFarSide(0);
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
    const far = createFarSide(0);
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

  it('never shows the whole world when the camera takes another way', () => {
    const ground = new Group();
    const full = new SphereGeometry(PLANET_RADIUS, 64, 48);
    const [one, two] = [new Mesh(full), new Mesh(full.clone())];
    ground.add(one, two);
    ground.updateMatrixWorld();
    const far = createFarSide(0);
    const half = (full.index?.count ?? 0) * 0.65;
    // Already in the first picture, and in the first of the other way.
    far.update(ground, 'out', [eye]);
    expect(two.geometry.drawRange.count).toBeLessThan(half);
    far.update(ground, 'opening', [new Vector3(0, 0, -60)]);
    expect(two.geometry.drawRange.count).toBeLessThan(half);
    const { index, drawRange } = two.geometry;
    const { position } = full.attributes;
    let nearest = Infinity;
    for (let i = 0; i < drawRange.count; i += 1) nearest = Math.min(nearest, -position.getZ(index?.getX(i) ?? 0));
    expect(nearest).toBeGreaterThan(-4);
    far.clear();
  });

  it('works ahead on all of a world of which only a slice is shown', () => {
    const ground = new Group();
    const full = new SphereGeometry(PLANET_RADIUS, 64, 48);
    const arc = windowed(full);
    const body = new Mesh(full);
    ground.add(body);
    ground.updateMatrixWorld();
    arc.show(0, false);
    const far = createFarSide(0);
    far.prepare(ground, 'near', [eye]);
    expect(body.geometry).toBe(full);
    arc.show(0, true);
    far.update(ground, 'near', [eye]);
    const ahead = body.geometry.drawRange.count;
    far.clear();
    // The same as when it is asked for at once.
    far.update(ground, 'near', [eye]);
    expect(body.geometry.drawRange.count).toBe(ahead);
    far.clear();
  });

  it('leaves out what looks away, on each side that is drawn', () => {
    const ground = new Group();
    // A pillar on the near side: half of it is behind itself, not behind the ball.
    const full = new CylinderGeometry(1, 1, 4, 64, 20).translate(0, 0, 14);
    const body = new Mesh(full, new MeshBasicMaterial());
    const ink = new Mesh(full, new MeshBasicMaterial({ side: BackSide }));
    const both = new Mesh(full, new MeshBasicMaterial({ side: DoubleSide }));
    ground.add(body, ink, both);
    ground.updateMatrixWorld();
    const far = createFarSide(0);
    far.update(ground, 'out', [eye]);
    const all = full.index?.count ?? 0;
    const count = (mesh: Mesh) => mesh.geometry.drawRange.count / all;
    expect(count(both)).toBe(1);
    expect(count(body)).toBeGreaterThan(0.5);
    expect(count(body)).toBeLessThan(0.7);
    expect(count(ink)).toBeGreaterThan(0.5);
    expect(count(ink)).toBeLessThan(0.7);
    far.clear();
  });

  it('draws a light world whole', () => {
    const ground = new Group();
    const ball = new Mesh(new SphereGeometry(PLANET_RADIUS, 64, 48), new MeshBasicMaterial());
    const { geometry } = ball;
    ground.add(ball);
    createFarSide().update(ground, 'opening', [new Vector3(0, 40, 0)]);
    expect(ball.geometry).toBe(geometry);
    createFarSide(0).update(ground, 'opening', [new Vector3(0, 40, 0)]);
    expect(ball.geometry).not.toBe(geometry);
    // What grows on it counts too: a bare ground under many plants is not light.
    ball.geometry = geometry;
    ground.add(new InstancedMesh(new SphereGeometry(0.1, 32, 16), undefined, 60));
    createFarSide().update(ground, 'opening', [new Vector3(0, 40, 0)]);
    expect(ball.geometry).not.toBe(geometry);
  });
});
