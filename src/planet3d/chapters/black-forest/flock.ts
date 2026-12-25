import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, type BufferGeometry, type Group, type Material, type Matrix4 } from 'three';
import type { Disposer } from '../../render/disposer';

/**
 * Many copies of one shape in two draws: colour and ink. Every picture, only
 * the copies that can be seen are put in, so a phone never draws the rest.
 * Each copy carries four numbers of its own (how open, which phase...).
 */
export interface Flock {
  begin(): void;
  push(place: Matrix4, a: number, b: number, c: number, d: number): void;
  end(): void;
  /** Far from the camera, or on a small phone, the outline can go. */
  setInk(on: boolean): void;
  readonly meshes: readonly InstancedMesh[];
}

export interface FlockShape {
  body: BufferGeometry;
  hull?: BufferGeometry;
}

export const createFlock = (
  parent: Group,
  disposer: Disposer,
  shape: FlockShape,
  capacity: number,
  body: Material,
  ink: Material | null
): Flock => {
  const traits = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
  const add = (geometry: BufferGeometry, material: Material) => {
    disposer.add(geometry).setAttribute('aTrait', traits);
    const mesh = disposer.add(new InstancedMesh(geometry, material, capacity));
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  };
  const solid = add(shape.body, body);
  const line = ink && shape.hull ? add(shape.hull, ink) : null;
  if (line) line.instanceMatrix = solid.instanceMatrix;
  const meshes = line ? [solid, line] : [solid];
  let size = 0;
  let inked = true;
  return {
    meshes,
    begin() {
      size = 0;
    },
    push(place, a, b, c, d) {
      if (size >= capacity) return;
      place.toArray(solid.instanceMatrix.array, size * 16);
      traits.setXYZW(size, a, b, c, d);
      size += 1;
    },
    end() {
      solid.count = size;
      solid.visible = size > 0;
      if (line) {
        line.count = size;
        line.visible = size > 0 && inked;
      }
      solid.instanceMatrix.needsUpdate = true;
      traits.needsUpdate = true;
    },
    setInk(on) {
      inked = on;
    }
  };
};
