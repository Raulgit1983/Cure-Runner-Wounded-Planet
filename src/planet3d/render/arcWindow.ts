import type { BufferGeometry } from 'three';

/**
 * The running camera sees a slice of the world. The triangles of a ground mesh
 * are sorted by their angle along the track, once, and then only a range of
 * them is drawn. No extra draw calls, nothing allocated while running.
 */
export interface ArcWindow {
  /** `whole` for the shots from far away. */
  show(travel: number, whole: boolean): void;
}

const SECTORS = 72;
const SECTOR = (Math.PI * 2) / SECTORS;
/** Checked against full pictures all the way round: no pixel changes. */
const BEHIND = (75 * Math.PI) / 180;
const AHEAD = (80 * Math.PI) / 180;
/** For what stays close to the ground: the horizon hides it much sooner than a root. */
export const LOW_AHEAD = (56 * Math.PI) / 180;

/** Which sectors to draw. `count` never passes a full turn. */
export const sectorsInView = (travel: number, behind = BEHIND, ahead = AHEAD) => {
  const first = Math.floor((travel - behind) / SECTOR);
  const last = Math.ceil((travel + ahead) / SECTOR);
  return { first: ((first % SECTORS) + SECTORS) % SECTORS, count: Math.min(SECTORS, last - first) };
};

/** The same question for one thing that stands at `angle`, such as a plant. */
export const standsInView = (angle: number, travel: number, behind = BEHIND, ahead = AHEAD) => {
  const lap = Math.PI * 2;
  const passed = (((angle - travel + behind) % lap) + lap) % lap;
  return passed <= behind + ahead;
};

/**
 * Sorted indices, twice in a row so that a window can cross the end, and where
 * each sector starts. Positions are read as x, y: the track's own plane.
 */
export const sortByArc = (indices: ArrayLike<number>, x: (i: number) => number, y: (i: number) => number) => {
  const buckets: number[][] = Array.from({ length: SECTORS }, () => []);
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]];
    const angle = Math.atan2(x(a) + x(b) + x(c), y(a) + y(b) + y(c));
    const sector = Math.floor(angle / SECTOR + SECTORS) % SECTORS;
    buckets[sector].push(a, b, c);
  }
  const sorted = buckets.flat();
  const offsets = [0];
  for (let i = 0; i < SECTORS * 2; i += 1) offsets.push(offsets[i] + buckets[i % SECTORS].length);
  return { indices: [...sorted, ...sorted], offsets };
};

export const windowed = (geometry: BufferGeometry, ahead = AHEAD): ArcWindow => {
  const { index } = geometry;
  if (!index) throw new Error('Only indexed geometry can be windowed.');
  const positions = geometry.attributes.position;
  const total = index.count;
  const { indices, offsets } = sortByArc(index.array, (i) => positions.getX(i), (i) => positions.getY(i));
  geometry.setIndex(indices);
  geometry.setDrawRange(0, total);
  // For whoever needs all of it while only a window is shown.
  geometry.userData.whole = total;
  return {
    show(travel, whole) {
      if (whole) {
        geometry.setDrawRange(0, total);
        return;
      }
      const { first, count } = sectorsInView(travel, BEHIND, ahead);
      geometry.setDrawRange(offsets[first], offsets[first + count] - offsets[first]);
    }
  };
};
