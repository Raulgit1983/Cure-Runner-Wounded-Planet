import type { Direction } from '../../contracts';
import { between, createRandom, mix, smoothstep } from '../../core/random';
import { LIGHT_SLOTS } from '../../render/worldUniforms';
import { createPlates, type Plate } from './plates';

/**
 * Where everything stands on the mountain's ground, pure and without three.
 *
 * Mateo's sheet has two rows of crystals crossing each other in front of the
 * mountain, and he wrote "MIRROR" on the biggest. So: a wall of leaning
 * crystals behind the path, taller ones behind that, small ones close to it,
 * and mirrors set into the ground on the viewer's side.
 */
const DEGREE = Math.PI / 180;
/** Radians along the path of the low place in the wall. */
const CLEARING = 0.2;

export type ClusterKind = 'wall' | 'great' | 'small' | 'cap';
export interface Cluster {
  kind: ClusterKind;
  angle: number;
  /** Degrees: positive towards the viewer, negative towards the mountain. */
  latitude: number;
  light: number;
  size: number;
}
export interface Bud {
  direction: Direction;
  angle: number;
  latitude: number;
}
export interface MountainLayout {
  plates: Plate[];
  /** The light of each plate that holds a mirror; -1 for plain slate. */
  mirrorOf: number[];
  /** The light nearest to each plate: its cracks shine with it. */
  lightOf: number[];
  clusters: Cluster[];
  /** Small crystals beside the path that answer a note. */
  buds: Bud[];
  lights: Direction[];
  /** The mirror in the middle of the opening shot. */
  heart: number;
  /** Lights in the order in which a passer-by would wake them. */
  wakeOrder: number[];
}

/** Nothing taller than a pebble may stand nearer to the running line than this. */
export const CLEAR_DEGREES = 9.4;
const MIRRORS = { from: 10, to: 47 };
const WALL = 34;
const GREAT = 22;
const CAPS = 9;
const BUDS = 46;

export const directionAt = (angle: number, latitude: number): Direction => {
  const lift = latitude * DEGREE;
  return [Math.sin(angle) * Math.cos(lift), Math.cos(angle) * Math.cos(lift), Math.sin(lift)];
};
export const angleOf = ([x, y]: Direction) => Math.atan2(x, y);
const latitudeOf = ([, , z]: Direction) => Math.asin(z) / DEGREE;
const dot = (a: Direction, b: Direction) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nearest = (lights: readonly Direction[], to: Direction) =>
  lights.reduce((best, light, index) => (dot(light, to) > dot(lights[best], to) ? index : best), 0);

export const createLayout = (): MountainLayout => {
  const random = createRandom(717);
  const plates = createPlates();
  const lights: Direction[] = [];
  const mirrorOf = plates.map(({ centre }) => {
    const latitude = latitudeOf(centre);
    return latitude > MIRRORS.from && latitude < MIRRORS.to ? lights.push(centre) - 1 : -1;
  });
  const mirrors = lights.length;

  const ring = (count: number, kind: ClusterKind, latitude: () => number, size: () => number, own: boolean) =>
    Array.from({ length: count }, (_, i): Cluster => {
      const angle = ((i + between(random, -0.28, 0.28)) / count) * Math.PI * 2;
      const at = latitude();
      const place = directionAt(angle, at);
      // The wall wakes with the mirror across the path: light falls on it and is thrown on.
      const light = own ? lights.push(place) - 1 : nearest(lights.slice(0, mirrors), directionAt(angle - 0.12, 24));
      return { kind, angle, latitude: at, light, size: size() };
    });
  const clusters = [
    ...ring(WALL, 'wall', () => between(random, -24, -20.5), () => between(random, 0.82, 1.12), false),
    ...ring(GREAT, 'great', () => between(random, -33, -29), () => between(random, 0.9, 1.2), true),
    ...ring(LIGHT_SLOTS - mirrors - GREAT, 'small', () => between(random, -16, -12.5), () => between(random, 0.8, 1.2), true),
    ...ring(CAPS, 'cap', () => between(random, 56, 70), () => between(random, 0.7, 1.1), false),
    ...ring(CAPS, 'cap', () => between(random, -72, -52), () => between(random, 0.9, 1.4), false)
  ];

  // Where he waits on the entry screen the wall is low, and the double peak
  // looks over it.
  for (const cluster of clusters) {
    if (cluster.kind !== 'wall' && cluster.kind !== 'great') continue;
    const beside = Math.abs(Math.atan2(Math.sin(cluster.angle - CLEARING), Math.cos(cluster.angle - CLEARING)));
    cluster.size *= mix(0.42, 1, smoothstep(0.2, 0.46, beside));
  }

  const buds = Array.from({ length: BUDS }, (_, i): Bud => {
    const near = i % 3 !== 0;
    const angle = ((i + between(random, -0.2, 0.2)) / BUDS) * Math.PI * 2;
    const latitude = near ? between(random, CLEAR_DEGREES, 17) : between(random, -12, -CLEAR_DEGREES);
    return { direction: directionAt(angle, latitude), angle, latitude };
  });

  const wakeOrder = lights
    .map((light, index) => ({ index, rank: Math.abs(latitudeOf(light)) * 0.6 + ((angleOf(light) / DEGREE + 360) % 360) * 0.02 + random() * 9 }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ index }) => index);

  return {
    plates,
    mirrorOf,
    lightOf: plates.map(({ centre }) => nearest(lights, centre)),
    clusters,
    buds,
    lights,
    heart: nearest(lights.slice(0, mirrors), directionAt(-1.38, 23)),
    wakeOrder
  };
};

/**
 * Chooses the crystal that answers a note: one still asleep where the camera
 * looks, or else the one there that has rested longest.
 */
export const pickBud = (buds: readonly Bud[], isTaken: (index: number) => boolean, restedSince: (index: number) => number, travel: number) => {
  let best: number | null = null;
  let score = Infinity;
  buds.forEach(({ angle }, index) => {
    const turn = angle - travel;
    const ahead = Math.atan2(Math.sin(turn), Math.cos(turn));
    if (ahead < 0.12 || ahead > 0.62) return;
    const value = (isTaken(index) ? 100 + restedSince(index) : 0) + Math.abs(ahead - 0.34);
    if (value < score) {
      score = value;
      best = index;
    }
  });
  return best;
};
