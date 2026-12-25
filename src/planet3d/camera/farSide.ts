import { BufferAttribute, BufferGeometry, Mesh, Vector3, type Object3D } from 'three';
import { PLANET_RADIUS } from '../content/worldConfig';

/**
 * Seen from outside, half of a world is hidden by the world itself. While the
 * camera is away, every large mesh of the ground is drawn without the triangles
 * that no point of the camera's way can see. The mesh keeps its geometry: a
 * lighter one, with the same vertices and fewer indices, stands in for it.
 */
export interface FarSide {
  /**
   * Once per picture, after the world has placed itself. `shot` says which way
   * the camera takes; `from` are the points of it. Works through one mesh per
   * picture, so nobody notices the work.
   */
  update(ground: Object3D, shot: FarShot, from: readonly Vector3[]): void;
  /** The world is about to go. */
  clear(): void;
}
/** `near` and `far`: the two halves of the way out. They overlap, see `follows`. */
export type FarShot = 'none' | 'opening' | 'near' | 'far' | 'out';

/** Fewer triangles than this are not worth it. */
const WORTH = 1500;
/** Of the ball that hides things. Smaller than the ground: a margin at the edge. */
const HIDES: Readonly<Record<FarShot, number>> = {
  none: 0,
  // The world still turns a little in this one.
  opening: PLANET_RADIUS * 0.94,
  near: PLANET_RADIUS * 0.985,
  far: PLANET_RADIUS * 0.985,
  out: PLANET_RADIUS * 0.985
};

/**
 * From one of these to the next the camera has not left what the last one shows,
 * so the meshes change over one by one. Any other change starts from the whole.
 */
const follows = (from: FarShot, to: FarShot) =>
  (from === 'near' && to === 'far') || (from === 'far' && (to === 'out' || to === 'near'));

/** Whether a ball of that radius around the centre stands between eye and point. */
export const hiddenByBall = (eye: Vector3, x: number, y: number, z: number, radius: number) => {
  const dx = x - eye.x;
  const dy = y - eye.y;
  const dz = z - eye.z;
  const length = dx * dx + dy * dy + dz * dz;
  // The nearest the line of sight comes to the centre, as a share of its length.
  const t = -(eye.x * dx + eye.y * dy + eye.z * dz) / length;
  if (t <= 0 || t >= 1) return false;
  const px = eye.x + dx * t;
  const py = eye.y + dy * t;
  const pz = eye.z + dz * t;
  return px * px + py * py + pz * pz < radius * radius;
};

interface Entry {
  meshes: Mesh[];
  full: BufferGeometry;
  light: BufferGeometry | null;
  /** Per vertex: 0 not asked yet, 1 hidden, 2 seen. */
  known: Uint8Array;
}

export const createFarSide = (): FarSide => {
  let entries: Entry[] | null = null;
  let shot: FarShot = 'none';
  let next = 0;
  const at = new Vector3();

  const collect = (ground: Object3D) => {
    const found = new Map<BufferGeometry, Entry>();
    ground.traverse((object) => {
      if (!(object instanceof Mesh) || 'isInstancedMesh' in object) return;
      const full: BufferGeometry = object.geometry;
      if (!full.index || full.index.count / 3 < WORTH) return;
      const entry = found.get(full) ?? { meshes: [], full, light: null, known: new Uint8Array(full.attributes.position.count) };
      entry.meshes.push(object);
      found.set(full, entry);
    });
    return [...found.values()];
  };
  const restore = () => {
    for (const { meshes, full } of entries ?? []) for (const mesh of meshes) mesh.geometry = full;
  };

  const thin = (entry: Entry, from: readonly Vector3[]) => {
    const { full, known, meshes } = entry;
    const index = full.index as BufferAttribute;
    // What the world wants to show now: a window of its indices, or all of them.
    const first = full.drawRange.start;
    const count = Math.min(index.count - first, full.drawRange.count);
    if (!entry.light) {
      const light = new BufferGeometry();
      for (const [name, attribute] of Object.entries(full.attributes)) light.setAttribute(name, attribute);
      light.setIndex(new BufferAttribute(new Uint32Array(count), 1));
      light.boundingSphere = full.boundingSphere;
      entry.light = light;
    }
    const { light } = entry;
    const out = light.index as BufferAttribute;
    if (out.count < count) return;
    const { position } = full.attributes;
    // The world may have turned since the last picture was drawn.
    meshes[0].updateWorldMatrix(true, false);
    const place = meshes[0].matrixWorld;
    known.fill(0);
    const seen = (vertex: number) => {
      if (known[vertex] === 0) {
        at.fromBufferAttribute(position, vertex).applyMatrix4(place);
        known[vertex] = 1;
        for (const eye of from) {
          if (hiddenByBall(eye, at.x, at.y, at.z, HIDES[shot])) continue;
          known[vertex] = 2;
          break;
        }
      }
      return known[vertex] === 2;
    };
    let kept = 0;
    for (let i = first; i < first + count; i += 3) {
      const a = index.getX(i);
      const b = index.getX(i + 1);
      const c = index.getX(i + 2);
      if (!seen(a) && !seen(b) && !seen(c)) continue;
      out.setX(kept, a);
      out.setX(kept + 1, b);
      out.setX(kept + 2, c);
      kept += 3;
    }
    out.needsUpdate = true;
    light.setDrawRange(0, kept);
    for (const mesh of meshes) mesh.geometry = light;
  };

  return {
    update(ground, wanted, from) {
      if (wanted !== shot) {
        if (!follows(shot, wanted)) restore();
        shot = wanted;
        next = 0;
      }
      if (shot === 'none') return;
      entries ??= collect(ground);
      if (next < entries.length) {
        thin(entries[next], from);
        next += 1;
      }
    },
    clear() {
      restore();
      for (const { light } of entries ?? []) light?.dispose();
      entries = null;
      shot = 'none';
    }
  };
};
