import { BackSide, BufferAttribute, BufferGeometry, FrontSide, InstancedMesh, Matrix4, Mesh, Vector3, type Material, type Object3D } from 'three';
import { PLANET_RADIUS } from '../content/worldConfig';

/**
 * Seen from outside, half of a world is hidden by the world itself, and of what
 * is left many triangles look away: no point of the camera's way can see them.
 * While the camera is away, every large mesh of the ground is drawn without
 * both. The mesh keeps its geometry: a lighter one, with the same vertices and
 * fewer indices, stands in for it.
 */
export interface FarSide {
  /**
   * Once per picture, after the world has placed itself. `shot` says which way
   * the camera takes; `from` are the points of it. On the way out it works
   * through one mesh per picture; any other change is complete at once, so that
   * no picture ever shows the whole world.
   */
  update(ground: Object3D, shot: FarShot, from: readonly Vector3[]): void;
  /**
   * Works ahead for a shot that is about to come, one mesh per picture, while
   * the camera is still close and the ground has come to rest.
   */
  prepare(ground: Object3D, shot: FarShot, from: readonly Vector3[]): void;
  /** The world is about to go. */
  clear(): void;
}
/** `near` and `far`: the two halves of the way out. They overlap, see `follows`. */
export type FarShot = 'none' | 'opening' | 'near' | 'far' | 'out';

/** Fewer triangles than this are not worth it. */
const WORTH = 1500;
/**
 * A ground with fewer triangles than this in all, every copy of its plants
 * included, is always drawn whole: it is far inside what a picture may cost.
 * Chomper's shore turns a long way in its opening, and what is chosen for one
 * stand of it is not right for the next.
 */
const LIGHT_WORLD = 40_000;
/** Of the ball that hides things. Smaller than the ground: a margin at the edge. */
const HIDES: Readonly<Record<FarShot, number>> = {
  none: 0,
  // The world still turns a little in this one.
  opening: PLANET_RADIUS * 0.97,
  near: PLANET_RADIUS * 0.985,
  far: PLANET_RADIUS * 0.985,
  out: PLANET_RADIUS * 0.985
};
/**
 * How far a triangle must look away, as the sine of the angle: roots sway, the
 * ink stands a little off its shape, and the opening turns.
 */
const LOOKS_AWAY = 0.3;
/** How far the ink stands off its shape, and how much more per unit of distance. */
const INK = 0.02;
const INK_FAR = 0.0011;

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
  /** 1: drawn from the front, -1: ink, drawn from behind, 0: both. */
  side: 1 | -1 | 0;
  /** Per vertex: 0 not asked yet, 1 hidden, 2 seen. */
  known: Uint8Array;
}

export const createFarSide = (lightWorld = LIGHT_WORLD): FarSide => {
  let entries: Entry[] | null = null;
  let shot: FarShot = 'none';
  let next = 0;
  /** What `prepare` has done so far, and for which stand of the ground. */
  let ahead: { shot: FarShot; turned: number; done: number } | null = null;
  const inverse = new Matrix4();
  /** The points of the way, as the mesh sees them. Grows once to the longest way. */
  const eyes: Vector3[] = [];

  const collect = (ground: Object3D) => {
    const found = new Map<string, Entry>();
    let triangles = 0;
    ground.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const full: BufferGeometry = object.geometry;
      const copies = object instanceof InstancedMesh ? object.instanceMatrix.count : 1;
      triangles += ((full.index ?? full.attributes.position).count / 3) * copies;
      if (object instanceof InstancedMesh || !full.index || full.index.count / 3 < WORTH) return;
      const { side: drawn } = object.material as Material;
      const side = drawn === FrontSide ? 1 : drawn === BackSide ? -1 : 0;
      const key = `${full.uuid} ${side}`;
      const entry = found.get(key) ?? { meshes: [], full, light: null, side, known: new Uint8Array(full.attributes.position.count) };
      entry.meshes.push(object);
      found.set(key, entry);
    });
    return triangles < lightWorld ? [] : [...found.values()];
  };
  const restore = () => {
    for (const { meshes, full } of entries ?? []) for (const mesh of meshes) mesh.geometry = full;
  };

  const thin = (entry: Entry, wanted: FarShot, from: readonly Vector3[]) => {
    const { full, known, meshes, side } = entry;
    const index = full.index as BufferAttribute;
    // What the world wants to show now: a window of its indices, or all of them.
    // Ahead of time the window is still the small one of the run.
    const early = wanted !== shot && full.userData.whole !== undefined;
    const first = early ? 0 : full.drawRange.start;
    const count = early ? (full.userData.whole as number) : Math.min(index.count - first, full.drawRange.count);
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
    const { array } = full.attributes.position;
    // The world may have turned since the last picture was drawn. The centre of
    // the ball is the centre of the mesh too, so the eyes go to it.
    meshes[0].updateWorldMatrix(true, false);
    inverse.copy(meshes[0].matrixWorld).invert();
    while (eyes.length < from.length) eyes.push(new Vector3());
    for (let i = 0; i < from.length; i += 1) eyes[i].copy(from[i]).applyMatrix4(inverse);
    known.fill(0);
    const hides = HIDES[wanted];
    const seen = (vertex: number) => {
      if (known[vertex] === 0) {
        known[vertex] = 1;
        for (let i = 0; i < from.length; i += 1) {
          if (hiddenByBall(eyes[i], array[vertex * 3], array[vertex * 3 + 1], array[vertex * 3 + 2], hides)) continue;
          known[vertex] = 2;
          break;
        }
      }
      return known[vertex] === 2;
    };
    const hull = side < 0 ? full.attributes.aHull?.array : undefined;
    /** Whether some eye is on the side that is drawn, or nearly. */
    const faces = (a: number, b: number, c: number) => {
      if (side === 0) return true;
      for (let i = 0; i < from.length; i += 1) {
        const eye = eyes[i];
        let ax = array[a * 3];
        let ay = array[a * 3 + 1];
        let az = array[a * 3 + 2];
        // The ink is pushed out of its shape, and in a groove that turns it.
        const out = hull ? INK + INK_FAR * Math.sqrt((eye.x - ax) ** 2 + (eye.y - ay) ** 2 + (eye.z - az) ** 2) : 0;
        let bx = array[b * 3];
        let by = array[b * 3 + 1];
        let bz = array[b * 3 + 2];
        let cx = array[c * 3];
        let cy = array[c * 3 + 1];
        let cz = array[c * 3 + 2];
        if (hull) {
          ax += hull[a * 3] * out;
          ay += hull[a * 3 + 1] * out;
          az += hull[a * 3 + 2] * out;
          bx += hull[b * 3] * out;
          by += hull[b * 3 + 1] * out;
          bz += hull[b * 3 + 2] * out;
          cx += hull[c * 3] * out;
          cy += hull[c * 3 + 1] * out;
          cz += hull[c * 3 + 2] * out;
        }
        const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
        const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
        const nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        const dx = eye.x - ax;
        const dy = eye.y - ay;
        const dz = eye.z - az;
        const edge = LOOKS_AWAY * Math.sqrt((nx * nx + ny * ny + nz * nz) * (dx * dx + dy * dy + dz * dz));
        if ((nx * dx + ny * dy + nz * dz) * side >= -edge) return true;
      }
      return false;
    };
    const all = index.array;
    const to = out.array;
    let kept = 0;
    for (let i = first; i < first + count; i += 3) {
      const a = all[i];
      const b = all[i + 1];
      const c = all[i + 2];
      if ((!seen(a) && !seen(b) && !seen(c)) || !faces(a, b, c)) continue;
      to[kept] = a;
      to[kept + 1] = b;
      to[kept + 2] = c;
      kept += 3;
    }
    out.needsUpdate = true;
    light.setDrawRange(0, kept);
  };
  const show = ({ meshes, light }: Entry) => {
    if (light) for (const mesh of meshes) mesh.geometry = light;
  };

  return {
    update(ground, wanted, from) {
      const before = shot;
      if (wanted !== shot) {
        shot = wanted;
        next = 0;
        if (shot === 'none') {
          restore();
          ahead = null;
          return;
        }
        if (!follows(before, shot)) {
          entries ??= collect(ground);
          const ready = ahead?.shot === shot && ahead.turned === ground.rotation.z ? ahead.done : 0;
          for (; next < entries.length; next += 1) {
            if (next >= ready) thin(entries[next], shot, from);
            show(entries[next]);
          }
        }
        ahead = null;
      }
      if (shot === 'none') return;
      entries ??= collect(ground);
      if (next < entries.length) {
        thin(entries[next], shot, from);
        show(entries[next]);
        next += 1;
      }
    },
    prepare(ground, wanted, from) {
      if (shot !== 'none') return;
      entries ??= collect(ground);
      const turned = ground.rotation.z;
      if (ahead?.shot !== wanted || ahead.turned !== turned) ahead = { shot: wanted, turned, done: 0 };
      if (ahead.done >= entries.length) return;
      thin(entries[ahead.done], wanted, from);
      ahead.done += 1;
    },
    clear() {
      restore();
      for (const { light } of entries ?? []) light?.dispose();
      entries = null;
      ahead = null;
      shot = 'none';
    }
  };
};
