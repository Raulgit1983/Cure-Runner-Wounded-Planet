import { CatmullRomCurve3, Color, Vector3 } from 'three';
import { PLANET_RADIUS, type PlanetPalette } from '../content/worldConfig';
import { between, createRandom, smoothstep } from '../core/random';
import { GeometryBuilder } from '../render/GeometryBuilder';
import { directionFrom, type PlanetLayout } from './planetLayout';
import { ROOT_PLANS } from './rootPlans';
import { slerpDirections, tangentFrame, toVector } from './surface';

export interface RootBud {
  position: Vector3;
  along: number;
  sway: number;
  light: number;
  size: number;
}

export interface RootSet {
  roots: ReturnType<GeometryBuilder['build']>;
  cuffs: ReturnType<GeometryBuilder['build']>;
  buds: RootBud[];
}

const nearestLight = (layout: PlanetLayout, direction: Vector3) => {
  let best = layout.panels[0].light;
  let nearest = Infinity;
  for (const panel of layout.panels) {
    const angle = direction.angleTo(toVector(panel.centre));
    if (angle < nearest) {
      nearest = angle;
      best = panel.light;
    }
  }
  return best;
};

export const createRoots = (layout: PlanetLayout, palette: PlanetPalette): RootSet => {
  const random = createRandom(2026);
  const wood = new GeometryBuilder();
  const metal = new GeometryBuilder();
  const buds: RootBud[] = [];
  const bark = new Color(palette.root);
  const pale = new Color(palette.rootLight);
  const cuffColour = new Color(palette.hub);

  const tube = (
    centre: (t: number) => Vector3,
    radius: (t: number) => number,
    steps: number,
    options: { light: number; sway: (t: number) => number; tone: number; from?: number }
  ) => {
    const columns = 6;
    const first = wood.count;
    let side = new Vector3();
    const from = options.from ?? 0;
    for (let step = 0; step <= steps; step += 1) {
      const t = from + (1 - from) * (step / steps);
      const here = centre(t);
      const tangent = centre(Math.min(1, t + 0.01))
        .sub(centre(Math.max(0, t - 0.01)))
        .normalize();
      if (step === 0) {
        side = new Vector3(0.31, 0.52, 0.79).cross(tangent).normalize();
      } else {
        side.addScaledVector(tangent, -side.dot(tangent)).normalize();
      }
      const other = new Vector3().crossVectors(tangent, side);
      const colour = bark.clone().lerp(pale, options.tone * 0.6 + t * 0.4);
      for (let column = 0; column <= columns; column += 1) {
        const theta = (column / columns) * Math.PI * 2;
        const normal = side
          .clone()
          .multiplyScalar(Math.cos(theta))
          .addScaledVector(other, Math.sin(theta));
        // Knots and grooves so the silhouette is never a clean pipe.
        const knot = 1 + 0.14 * Math.sin(t * 34 + theta * 2) + 0.08 * Math.sin(t * 71 + theta);
        wood.vertex({
          position: here.clone().addScaledVector(normal, radius(t) * knot),
          normal,
          colour,
          mark: [theta * 0.42, t * steps * 0.16],
          light: [options.light, -1],
          along: t,
          sway: options.sway(t)
        });
      }
    }
    wood.grid(first, steps + 1, columns + 1, true);
  };

  for (const plan of ROOT_PLANS) {
    const direction = toVector(directionFrom(plan.longitude, plan.latitude));
    const frame = tangentFrame(direction);
    const light = nearestLight(layout, direction);
    const base = direction.clone().multiplyScalar(PLANET_RADIUS);
    // `forward` runs along the track, `outward` away from it.
    const forward = new Vector3(direction.y, -direction.x, 0).normalize();
    const outward = new Vector3().crossVectors(forward, direction).normalize();
    if (outward.z * Math.sign(plan.latitude) < 0) outward.negate();
    const at = (rise: number, bend: number) =>
      base
        .clone()
        .addScaledVector(direction, rise)
        .addScaledVector(forward, plan.bendForward * bend)
        .addScaledVector(outward, plan.bendOutward * bend);
    const spine = new CatmullRomCurve3([
      at(-0.3, 0),
      at(1.3, 0.02),
      at(plan.length * 0.32, 0.16),
      at(plan.length * 0.56, 0.62),
      at(plan.length * 0.76, 0.7),
      at(plan.length, 1.35)
    ]);
    const sway = (t: number) => t;
    const phase = random() * 6.28;

    for (let strand = 0; strand < plan.strands; strand += 1) {
      const own = phase + (strand / plan.strands) * Math.PI * 2;
      const fork = own * 1.7;
      const reach = between(random, 0.86, 1);
      const spread = between(random, 0.9, 1.9);
      tube(
        (t) => {
          const s = t * reach;
          const twist = own + s * 9;
          const orbit = plan.thickness * (0.62 - 0.25 * s);
          const open = smoothstep(0.55, 1, s) * spread;
          return spine
            .getPoint(s)
            .addScaledVector(forward, Math.cos(twist) * orbit + Math.cos(fork) * open)
            .addScaledVector(outward, Math.sin(twist) * orbit + Math.sin(fork) * open);
        },
        (t) => plan.thickness * (0.64 * Math.pow(1 - t, 0.72) + 0.012),
        32,
        { light, sway, tone: strand % 2 }
      );
      // A fine twig that leaves each strand, as at the ends of his pencil lines.
      const leave = between(random, 0.5, 0.72);
      const twigAngle = fork + 1.4;
      const twigLength = between(random, 1.1, 2);
      const origin = spine.getPoint(leave * reach);
      const originOpen = smoothstep(0.55, 1, leave * reach) * spread;
      const twigBase = origin
        .addScaledVector(forward, Math.cos(fork) * originOpen)
        .addScaledVector(outward, Math.sin(fork) * originOpen);
      const heading = spine.getTangent(leave);
      tube(
        (t) =>
          twigBase
            .clone()
            .addScaledVector(heading, t * twigLength)
            .addScaledVector(forward, Math.cos(twigAngle) * t * t * twigLength * 0.8)
            .addScaledVector(outward, Math.sin(twigAngle) * t * t * twigLength * 0.8),
        (t) => plan.thickness * (0.22 * Math.sqrt(1 - t) + 0.004),
        12,
        { light, sway: (t) => leave + (1 - leave) * t, tone: 1 }
      );
      buds.push({
        position: twigBase
          .clone()
          .addScaledVector(heading, twigLength)
          .addScaledVector(forward, Math.cos(twigAngle) * twigLength * 0.8)
          .addScaledVector(outward, Math.sin(twigAngle) * twigLength * 0.8),
        along: 0.95,
        sway: 1,
        light,
        size: between(random, 0.12, 0.19)
      });
    }
    for (let i = 0; i < 4; i += 1) {
      const t = 0.3 + i * 0.16;
      const theta = i * 2.4 + phase;
      buds.push({
        position: spine
          .getPoint(t)
          .addScaledVector(forward, Math.cos(theta) * plan.thickness * 1.25)
          .addScaledVector(outward, Math.sin(theta) * plan.thickness * 1.25),
        along: t,
        sway: t,
        light,
        size: between(random, 0.07, 0.13)
      });
    }

    // Cuff: a collar on the sphere, ribbed like his cable, or a broken socket.
    const profile: Array<[number, number]> = [];
    const wide = plan.thickness * 1.75;
    if (plan.cuff === 'ribbed') {
      profile.push([wide * 1.45, -0.2], [wide * 1.4, 0.16], [wide * 1.18, 0.24], [wide, 1.15], [wide * 1.16, 1.2], [wide * 1.16, 1.42], [wide * 0.86, 1.46]);
      for (let i = 0; i < 5; i += 1) {
        const h = 1.55 + i * 0.22;
        profile.push([wide * 0.78, h], [wide * 0.96, h + 0.07], [wide * 0.96, h + 0.12], [wide * 0.78, h + 0.19]);
      }
      profile.push([wide * 0.55, 2.68]);
    } else if (plan.cuff === 'ring') {
      profile.push([wide * 1.3, -0.2], [wide * 1.24, 0.2], [wide * 1.02, 0.3], [wide * 0.96, 0.72], [wide * 1.16, 0.78], [wide * 1.16, 1.06], [wide * 0.94, 1.12], [wide * 0.6, 0.98]);
    } else {
      profile.push([wide * 1.7, -0.3], [wide * 1.62, 0.12], [wide * 1.5, 0.62], [wide * 1.36, 0.58], [wide * 1.2, -0.3]);
    }
    const segments = 28;
    const first = metal.count;
    const jags = Array.from({ length: segments }, () => between(random, 0.35, 1.7));
    const point = (ring: number, segment: number) => {
      const index = ((segment % segments) + segments) % segments;
      const theta = (index / segments) * Math.PI * 2;
      const [r, h] = profile[ring];
      const jagged = plan.cuff === 'broken' && h > 0.3 ? h * jags[index] : h;
      const wobble = 1 + 0.03 * Math.sin(theta * 3 + phase);
      return base
        .clone()
        .addScaledVector(direction, jagged)
        .addScaledVector(frame.east, Math.cos(theta) * r * wobble)
        .addScaledVector(frame.north, Math.sin(theta) * r * wobble);
    };
    for (let ring = 0; ring < profile.length; ring += 1) {
      for (let segment = 0; segment <= segments; segment += 1) {
        const here = point(ring, segment);
        const rising = point(Math.min(ring + 1, profile.length - 1), segment).sub(
          point(Math.max(ring - 1, 0), segment)
        );
        const around = point(ring, segment + 1).sub(point(ring, segment - 1));
        const normal = new Vector3().crossVectors(around, rising).normalize();
        metal.vertex({
          position: here,
          normal,
          colour: cuffColour,
          mark: [(1 - Math.abs((2 * segment) / segments - 1)) * wide * 3.4, profile[ring][1]],
          light: [light, -1]
        });
      }
    }
    metal.grid(first, profile.length, segments + 1, true);
  }

  // Vines that hug the shell, off the running line.
  const vines: ReadonlyArray<readonly [number, number, number, number]> = [
    [12, -35, 58, -30],
    [70, -38, 100, -33],
    [172, -38, 134, -31],
    [172, -38, 214, -31],
    [284, -37, 246, -33],
    [328, -36, 356, -31],
    [330, 70, 28, 34],
    [200, 68, 172, 36],
    [85, 66, 118, 38],
    [200, 68, 250, 40]
  ];
  for (const [lonA, latA, lonB, latB] of vines) {
    const from = toVector(directionFrom(lonA, latA));
    const to = toVector(directionFrom(lonB, latB));
    const side = new Vector3().crossVectors(from, to).normalize();
    const light = nearestLight(layout, to);
    const phase = random() * 6;
    for (let strand = 0; strand < 2; strand += 1) {
      tube(
        (t) =>
          slerpDirections(from, to, t)
            .addScaledVector(
              side,
              Math.sin(t * 7 + phase) * 0.07 * (1 - t * 0.3) + Math.sin(t * 19 + strand * 3.1) * 0.02
            )
            .normalize()
            .multiplyScalar(PLANET_RADIUS + 0.1 + 0.05 * Math.cos(t * 19 + strand * 3.1)),
        (t) => 0.15 * Math.sqrt(1 - t) + 0.01,
        28,
        { light, sway: () => 0, tone: strand }
      );
    }
  }

  return { roots: wood.build(), cuffs: metal.build(), buds };
};
