import { Group, Mesh, PlaneGeometry, Vector3, type PerspectiveCamera } from 'three';
import sharkUrl from '@/assets/creatures/tiburoncin-ok.png';
import { PLANET_RADIUS } from '../content/worldConfig';
import { mix, smoothstep } from '../core/random';
import type { Disposer } from '../render/disposer';
import { createGroundShadow } from './groundShadow';
import { createSpriteMaterial, loadDrawing } from './spriteMaterial';

/** Tiburoncín's drawing, as the 2D game shows it. */
export const sharkDrawingUrl = sharkUrl;

/** Measured from the alpha channel: the drawing fills x 50-1060, y 47-885. */
const SOURCE = { width: 1088, height: 900 };
const BODY_WIDTH = 1.5;
/** At the hero's shoulder, clear of his horns and of the path ahead. */
const GUARD = { x: 1.4, y: 1.75, z: -0.9 };
/** From one side to the other in about 0.12 s. */
const TURN_RATE = 17;

export interface SharkBillboard {
  readonly node: Group;
  /** Centre and radii of the flight, in world units. Tuned per framing. */
  readonly orbit: { x: number; y: number; z: number; radiusX: number; radiusY: number; radiusZ: number };
  /** 0 = free flight, 1 = at the hero's shoulder, guarding him. */
  closeness: number;
  /** Extra laps per second, for celebrations. */
  cheer: number;
  /** Finale only: one round trip about the hero, 0..1. */
  loop: number;
  /** Finale only: grows together with the hero, from his feet. */
  scale: number;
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

  // High and always behind the notes (z < 0), so gold is drawn over him.
  const orbit = { x: 2.05, y: 3.35, z: -1.75, radiusX: 1.0, radiusY: 0.26, radiusZ: 0.95 };
  const position = new Vector3();
  const before = new Vector3();
  const right = new Vector3();
  const lap = new Vector3();
  let angle = 0.6;
  let facing = 1;
  let heading = 1;
  let loop = 0;
  let scale = 1;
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
    get loop() {
      return loop;
    },
    set loop(value) {
      loop = value;
    },
    get scale() {
      return scale;
    },
    set scale(value) {
      scale = value;
    },
    update(time, seconds, heroHeight, camera) {
      angle += seconds * (0.85 + cheer * Math.PI * 2);
      if (seconds > 0) before.copy(position);
      const wide = 1 - closeness * 0.82;
      position.set(
        mix(orbit.x, GUARD.x, closeness) +
          Math.cos(angle) * orbit.radiusX * wide +
          // Makes room above the hero on a high jump.
          heroHeight * 0.32 * (1 - closeness),
        mix(orbit.y, GUARD.y, closeness) +
          Math.sin(angle * 2 + 0.6) * orbit.radiusY * wide +
          Math.sin(time * 2.3) * 0.07 +
          // Guarding him it rises with every jump.
          heroHeight * (0.56 + closeness * 0.44),
        mix(orbit.z, GUARD.z, closeness) + Math.sin(angle) * orbit.radiusZ * wide
      );
      if (loop > 0 && loop < 1) {
        // Leaves its flight, goes once around the hero and joins it again.
        const around = loop * Math.PI * 2 + 0.6;
        const joined = smoothstep(0, 0.2, loop) * smoothstep(1, 0.8, loop);
        lap.set(Math.cos(around) * 1.75, 1.0 + Math.sin(around) * 0.35, Math.sin(around) * 1.75);
        position.lerp(lap, joined);
      }
      position.multiplyScalar(scale);
      position.y += PLANET_RADIUS;
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      // Between two steps no time passes: keep the heading it had.
      if (started && seconds > 0) {
        drift = (position.dot(right) - before.dot(right)) / seconds;
        climb = (position.y - before.y) / seconds;
      }
      started = true;
      // Turns like paper on a stick: a snap, never a sliver. The drawing looks
      // left; positive facing means flying to the right.
      if (Math.abs(drift) > 0.22) heading = Math.sign(drift);
      const step = seconds * TURN_RATE;
      facing += Math.max(-step, Math.min(step, heading - facing));
      const turned = facing < 0 ? 1 : -1;
      sprite.position.copy(position);
      sprite.quaternion.copy(camera.quaternion);
      sprite.scale.set(turned * (0.6 + 0.4 * Math.abs(facing)) * scale, scale, 1);
      const bank = (1 - Math.abs(facing)) * 0.3;
      sprite.rotateZ(-turned * (Math.max(-0.22, Math.min(0.22, climb * 0.16)) + bank));
      // In front of the hero only while it circles him in the finale.
      sprite.renderOrder = position.z > 0.2 ? 11 : 9;
      const altitude = position.y - PLANET_RADIUS;
      shadow.update(position.x, position.z, (altitude / scale) * 0.45, 0.65, scale);
    }
  };
};
