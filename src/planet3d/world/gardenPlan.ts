import { BEATS_PER_LAP, PLANET_RADIUS } from '../content/worldConfig';
import { between, createRandom } from '../core/random';
import { directionFrom, PLASTER_SPOTS, type PlanetLayout, type Vec3 } from './planetLayout';

/**
 * Where the small plants of the planet sleep, close to the path on both sides.
 * Once the ground around the hero is lit, his notes wake these instead, so
 * every note keeps changing something he can see. Pure data, no three.
 */
export interface GardenSite {
  /** Radians along the track. */
  angle: number;
  latitude: number;
  direction: Vec3;
  size: number;
  /** 0 = curled fern with a drop of light, 1 = leaves around a bud. */
  kind: 0 | 1;
  /** Which way it leans, seen by the player. */
  turn: 1 | -1;
}

/** Two for every beat of the lap: the smallest gap between two notes. */
const SITES = BEATS_PER_LAP * 2;
/** Never closer to the path than this: plants must not look like obstacles. */
export const GARDEN_CLEARANCE_DEGREES = 7.5;

export const createGardenPlan = (layout: PlanetLayout): GardenSite[] => {
  const random = createRandom(3112);
  const taken = [
    ...layout.hubs.map((hub) => ({ at: hub.direction, radius: hub.radius + 0.3 })),
    ...PLASTER_SPOTS.map((spot) => ({ at: directionFrom(spot.longitude, spot.latitude), radius: 1.45 }))
  ];
  const free = (direction: Vec3) =>
    taken.every(({ at, radius }) => {
      const cosine = direction[0] * at[0] + direction[1] * at[1] + direction[2] * at[2];
      return Math.acos(Math.min(1, cosine)) * PLANET_RADIUS > radius;
    });
  return Array.from({ length: SITES }, (_, index): GardenSite => {
    const camera = index % 3 !== 2;
    let longitude = 0;
    let latitude = 0;
    let direction: Vec3 = [0, 1, 0];
    for (let attempt = 0; attempt < 24; attempt += 1) {
      longitude = ((index + between(random, -0.35, 0.35)) / SITES) * 360;
      latitude = camera ? between(random, 12, 24) : -between(random, 8, 14);
      direction = directionFrom(longitude, latitude);
      if (free(direction)) break;
    }
    return {
      angle: (longitude * Math.PI) / 180,
      latitude,
      direction,
      size: between(random, 0.75, 1.15) * (camera ? 1 : 1.15),
      kind: random() < 0.55 ? 0 : 1,
      turn: random() < 0.5 ? 1 : -1
    };
  });
};

/** Radians ahead of the hero where an opening plant is seen best. */
const SEEN = { from: 0.1, best: 0.3, to: 0.62 };

/**
 * The plant a note wakes: a sleeping one coming into view, or, when all of
 * them are open, the one in the best place, which nods.
 */
export const pickSite = (
  sites: readonly GardenSite[],
  isOpen: (index: number) => boolean,
  travel: number
): { index: number; asleep: boolean } | null => {
  const lap = Math.PI * 2;
  let best: { index: number; asleep: boolean } | null = null;
  let bestScore = Infinity;
  sites.forEach((site, index) => {
    const ahead = (((site.angle - travel) % lap) + lap) % lap;
    if (ahead < SEEN.from || ahead > SEEN.to) return;
    const asleep = !isOpen(index);
    const score = Math.abs(ahead - SEEN.best) + (asleep ? 0 : 1);
    if (score < bestScore) {
      bestScore = score;
      best = { index, asleep };
    }
  });
  return best;
};
