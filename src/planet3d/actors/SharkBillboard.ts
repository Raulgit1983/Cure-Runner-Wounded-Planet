import { Group, Mesh, PlaneGeometry, Vector3, type PerspectiveCamera } from 'three';
import sharkUrl from '@/assets/creatures/tiburoncin-ok.png';
import { PLANET_RADIUS } from '../content/worldConfig';
import type { Disposer } from '../render/disposer';
import { createGroundShadow } from './groundShadow';
import { createSpriteMaterial, loadDrawing } from './spriteMaterial';

/** Measured from the alpha channel: the drawing fills x 50-1060, y 47-885. */
const SOURCE = { width: 1088, height: 900 };
const BODY_WIDTH = 1.5;

export interface SharkBillboard {
  readonly node: Group;
  /** Centre and radii of the flight, in world units. Tuned per framing. */
  readonly orbit: { x: number; y: number; z: number; radiusX: number; radiusY: number; radiusZ: number };
  /** 0 = free orbit, 1 = pressed close to the hero (the shield, next stage). */
  closeness: number;
  /** Extra laps per second, for celebrations. */
  cheer: number;
  readonly position: Vector3;
  update(time: number, seconds: number, heroHeight: number, camera: PerspectiveCamera): void;
}

export const createSharkBillboard = async (
  anisotropy: number,
  disposer: Disposer
): Promise<SharkBillboard> => {
  const texture = await loadDrawing(sharkUrl, anisotropy, disposer);
  const height = (BODY_WIDTH * SOURCE.height) / SOURCE.width;
  const sprite = new Mesh(
    disposer.add(new PlaneGeometry(BODY_WIDTH, height)),
    disposer.add(createSpriteMaterial(texture))
  );
  // Paper seen from the back is still his drawing, only mirrored.
  sprite.material.side = 2;
  const shadow = createGroundShadow(
    {
      width: 1.3,
      canvas: height,
      footline: 0,
      across: new Vector3(1, 0, 0),
      away: new Vector3(1, 0, -0.4)
    },
    texture,
    disposer
  );
  shadow.castEnabled = false;
  const node = new Group();
  node.add(shadow.blob, sprite);

  const orbit = { x: 2.15, y: 2.95, z: -1, radiusX: 1.25, radiusY: 0.35, radiusZ: 1.5 };
  const position = new Vector3();
  const before = new Vector3();
  const right = new Vector3();
  let angle = 0.6;
  let facing = 1;
  let closeness = 0;
  let cheer = 0;
  let started = false;
  let drift = 1;
  let climb = 0;

  return {
    node,
    orbit,
    position,
    get closeness() {
      return closeness;
    },
    set closeness(value) {
      closeness = value;
    },
    get cheer() {
      return cheer;
    },
    set cheer(value) {
      cheer = value;
    },
    update(time, seconds, heroHeight, camera) {
      angle += seconds * (0.85 + cheer * Math.PI * 2);
      if (seconds > 0) before.copy(position);
      const wide = 1 - closeness * 0.45;
      position.set(
        orbit.x * (1 - closeness) + Math.cos(angle) * orbit.radiusX * wide,
        PLANET_RADIUS +
          orbit.y +
          Math.sin(angle * 2 + 0.6) * orbit.radiusY +
          Math.sin(time * 2.3) * 0.07 +
          // Guarding him it rises with every jump, and stays behind his face.
          heroHeight * (0.45 + closeness * 0.55) -
          closeness * 1.1,
        orbit.z * (1 - closeness) + Math.sin(angle) * orbit.radiusZ * wide * (1 - closeness * 0.5) - closeness * 0.75
      );
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      // Between two steps no time passes: keep the heading it had.
      if (started && seconds > 0) {
        drift = (position.dot(right) - before.dot(right)) / seconds;
        climb = (position.y - before.y) / seconds;
      }
      started = true;
      // Turns like paper on a stick: quick through the edge, flat either side.
      const wanted = Math.max(-1, Math.min(1, drift * 2.2));
      facing += (wanted - facing) * (1 - Math.exp(-seconds * 7));
      sprite.position.copy(position);
      sprite.quaternion.copy(camera.quaternion);
      // The drawing looks left; positive facing means flying to the right.
      sprite.rotateY(((facing + 1) / 2) * Math.PI);
      sprite.rotateZ((facing > 0 ? -1 : 1) * Math.max(-0.22, Math.min(0.22, climb * 0.16)));
      // Between passes in front of and behind the hero, draw order follows depth.
      sprite.renderOrder = position.z > 0.2 ? 11 : 9;
      const altitude = position.y - PLANET_RADIUS;
      shadow.update(position.x, position.z, altitude * 0.45, 0.65);
    }
  };
};
