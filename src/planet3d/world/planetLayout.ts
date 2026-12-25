import { clamp01, createRandom, smoothstep } from '../core/random';

/**
 * The plan of Mateo's planet: ring hubs of different sizes joined by struts,
 * with a curved panel in every gap. Pure data, no three.
 *
 * Hubs are placed by hand (not by a formula) in two loose rows on either side
 * of the track so struts cross the path like his spokes, and never regular.
 */
export type Vec3 = readonly [number, number, number];

export interface HubPlan {
  index: number;
  direction: Vec3;
  /** Degrees from the track. Positive faces the camera. */
  latitude: number;
  radius: number;
  height: number;
  /** Index into the shared light array. */
  light: number;
}

export interface StrutPlan {
  a: number;
  b: number;
  width: number;
}

export interface PanelPlan {
  index: number;
  light: number;
  hubs: readonly number[];
  /** One triangle, or two when Mateo's drawing leaves a bigger gap. */
  triangles: ReadonlyArray<{ hubs: readonly [number, number, number]; open: readonly boolean[] }>;
  centre: Vec3;
  latitude: number;
}

export interface PlanetLayout {
  hubs: HubPlan[];
  struts: StrutPlan[];
  panels: PanelPlan[];
  lightCount: number;
  /** Light indices from the track outwards: the order the planet wakes in. */
  wakeOrder: number[];
}

/** [longitude along the track, latitude, ring radius] */
const HUB_TABLE: ReadonlyArray<readonly [number, number, number]> = [
  // Camera side of the track.
  [4, 21, 1.55],
  [47, 17, 1.0],
  [88, 24, 1.75],
  [133, 18, 1.15],
  [176, 23, 1.6],
  [222, 17, 1.05],
  [262, 25, 1.8],
  [311, 19, 1.2],
  // Horizon side.
  [24, -19, 1.2],
  [68, -23, 1.7],
  [111, -17, 0.95],
  [152, -24, 1.65],
  [200, -18, 1.1],
  [243, -23, 1.6],
  [287, -17, 1.0],
  [334, -24, 1.75],
  // Shoulders.
  [18, 56, 1.35],
  [92, 60, 1.0],
  [158, 53, 1.5],
  [236, 58, 1.15],
  [304, 54, 1.45],
  [50, -56, 1.45],
  [122, -53, 1.1],
  [194, -58, 1.5],
  [266, -54, 1.2],
  [338, -58, 1.35],
  // Poles, a little off centre.
  [120, 84, 1.7],
  [300, -83, 1.6]
];

/** Mateo's crossed plasters, on the camera side where they pass close by. */
export const PLASTER = { length: 2.3, width: 0.74 } as const;
export const PLASTER_SPOTS = [
  { longitude: 60, latitude: 9.5, turn: 0.35, size: 1 },
  // Beside the biggest hub, for the opening shot.
  { longitude: 285, latitude: 9.5, turn: -0.5, size: 1.12 }
] as const;

const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const normalize = (a: Vec3): Vec3 => {
  const length = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};

export const directionFrom = (longitudeDegrees: number, latitudeDegrees: number): Vec3 => {
  const longitude = (longitudeDegrees * Math.PI) / 180;
  const latitude = (latitudeDegrees * Math.PI) / 180;
  return [
    Math.sin(longitude) * Math.cos(latitude),
    Math.cos(longitude) * Math.cos(latitude),
    Math.sin(latitude)
  ];
};

export const latitudeOf = (direction: Vec3) =>
  (Math.asin(Math.min(1, Math.max(-1, direction[2]))) * 180) / Math.PI;

/** Convex hull of points on a sphere: the natural set of triangles between hubs. */
const triangulate = (points: Vec3[]) => {
  const triangles: Array<[number, number, number]> = [];
  for (let a = 0; a < points.length; a += 1) {
    for (let b = a + 1; b < points.length; b += 1) {
      for (let c = b + 1; c < points.length; c += 1) {
        const normal = cross(sub(points[b], points[a]), sub(points[c], points[a]));
        const offset = dot(normal, points[a]);
        const sign = Math.sign(offset);
        const outside = points.every(
          (point, index) =>
            index === a || index === b || index === c || (dot(normal, point) - offset) * sign < 1e-9
        );
        if (outside) triangles.push(sign > 0 ? [a, b, c] : [a, c, b]);
      }
    }
  }
  return triangles;
};

const edgeKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/** How much lower ridges sit where feet pass. 0 on the track, 1 away from it. */
export const ridgeFactor = (latitudeDegrees: number) =>
  smoothstep(4, 15, Math.abs(latitudeDegrees));

export const createPlanetLayout = (): PlanetLayout => {
  const random = createRandom(1207);
  const directions = HUB_TABLE.map(([longitude, latitude]) => directionFrom(longitude, latitude));
  const triangles = triangulate(directions);

  const owners = new Map<string, number[]>();
  triangles.forEach((triangle, index) => {
    for (let side = 0; side < 3; side += 1) {
      const key = edgeKey(triangle[side], triangle[(side + 1) % 3]);
      owners.set(key, [...(owners.get(key) ?? []), index]);
    }
  });

  // Drop a few struts so some panels are larger, as in the drawing.
  const partner = new Map<number, number>();
  const dropped = new Set<string>();
  const degree = directions.map(
    (_, hub) => [...owners.keys()].filter((key) => key.split('-').includes(String(hub))).length
  );
  const candidates = [...owners.entries()]
    .map(([key, pair]) => {
      const [a, b] = key.split('-').map(Number);
      return { key, pair, a, b, length: Math.acos(Math.min(1, dot(directions[a], directions[b]))) };
    })
    .sort((left, right) => right.length - left.length);
  for (const { key, pair, a, b } of candidates) {
    if (dropped.size >= 9) break;
    if (partner.has(pair[0]) || partner.has(pair[1]) || degree[a] <= 5 || degree[b] <= 5) continue;
    partner.set(pair[0], pair[1]);
    partner.set(pair[1], pair[0]);
    dropped.add(key);
    degree[a] -= 1;
    degree[b] -= 1;
  }

  const panels: PanelPlan[] = [];
  triangles.forEach((triangle, index) => {
    const mate = partner.get(index);
    if (mate !== undefined && mate < index) return;
    const members = mate === undefined ? [triangle] : [triangle, triangles[mate]];
    const hubIds = [...new Set(members.flat())];
    const centre = normalize(
      hubIds.reduce<Vec3>(
        (sum, hub) => [
          sum[0] + directions[hub][0],
          sum[1] + directions[hub][1],
          sum[2] + directions[hub][2]
        ],
        [0, 0, 0]
      )
    );
    panels.push({
      index: panels.length,
      light: panels.length,
      hubs: hubIds,
      triangles: members.map((member) => ({
        hubs: member,
        open: [0, 1, 2].map((side) => dropped.has(edgeKey(member[side], member[(side + 1) % 3])))
      })),
      centre,
      latitude: latitudeOf(centre)
    });
  });

  const hubs = HUB_TABLE.map(([, latitude, radius], index): HubPlan => ({
    index,
    direction: directions[index],
    latitude,
    radius,
    height: 0.2 + radius * 0.13,
    light: panels.length + index
  }));

  const struts = [...owners.keys()]
    .filter((key) => !dropped.has(key))
    .map((key): StrutPlan => {
      const [a, b] = key.split('-').map(Number);
      return { a, b, width: 0.17 + random() * 0.08 };
    });

  const wakeOrder = [
    ...panels.map((panel) => ({ light: panel.light, latitude: Math.abs(panel.latitude) })),
    ...hubs.map((hub) => ({ light: hub.light, latitude: Math.abs(hub.latitude) }))
  ]
    .map((entry) => ({ ...entry, order: entry.latitude + random() * 9 }))
    .sort((left, right) => left.order - right.order)
    .map((entry) => entry.light);

  return { hubs, struts, panels, lightCount: panels.length + hubs.length, wakeOrder };
};

/** Light of the n-th place in the wake order for an overall progress of 0..1. */
export const lightForProgress = (rank: number, count: number, progress: number) => {
  const softness = 5;
  return clamp01((progress * (count + softness) - rank) / softness);
};
