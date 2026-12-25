import { Color, Vector3 } from 'three';
import { PLANET_RADIUS, type PlanetPalette } from '../content/worldConfig';
import { between, createRandom, mix, smoothstep } from '../core/random';
import { GeometryBuilder } from '../render/GeometryBuilder';
import { latitudeOf, ridgeFactor, type PlanetLayout } from './planetLayout';
import { slerpDirections, tangentFrame, toVector, wrap } from './surface';

/** Ring profile as [fraction of the radius, fraction of the height]. */
const RING_PROFILE: ReadonlyArray<readonly [number, number]> = [
  [1.04, -0.35],
  [1.0, 0.3],
  [0.93, 0.78],
  [0.82, 1.0],
  [0.7, 0.97],
  [0.61, 0.76],
  [0.57, 0.4],
  [0.55, -0.35]
];
const RING_SEGMENTS = 44;

/** Ring hubs and the struts between them, in one draw call. */
export const createMetalworkGeometry = (layout: PlanetLayout, palette: PlanetPalette) => {
  const random = createRandom(311);
  const builder = new GeometryBuilder();
  const hubColour = new Color(palette.hub);
  const strutColour = new Color(palette.strut);

  for (const hub of layout.hubs) {
    const frame = tangentFrame(toVector(hub.direction), random() * 6);
    const wobbleA = random() * Math.PI * 2;
    const wobbleB = random() * Math.PI * 2;
    const colour = hubColour.clone().multiplyScalar(between(random, 0.94, 1.1));
    const outline = (theta: number) =>
      1 + 0.035 * Math.sin(theta * 2 + wobbleA) + 0.022 * Math.sin(theta * 3 + wobbleB);
    const point = (ring: number, segment: number) => {
      const theta = (segment / RING_SEGMENTS) * Math.PI * 2;
      const [r, h] = RING_PROFILE[ring];
      const radius = hub.radius * r * outline(theta);
      return wrap(frame, Math.cos(theta) * radius, Math.sin(theta) * radius, hub.height * h);
    };
    const first = builder.count;
    for (let ring = 0; ring < RING_PROFILE.length; ring += 1) {
      for (let segment = 0; segment <= RING_SEGMENTS; segment += 1) {
        const here = point(ring, segment);
        const inward = point(Math.min(ring + 1, RING_PROFILE.length - 1), segment).sub(
          point(Math.max(ring - 1, 0), segment)
        );
        const around = point(ring, segment + 1).sub(point(ring, segment - 1));
        const normal = new Vector3().crossVectors(around, inward).normalize();
        if (normal.dot(here) < 0 && ring > 0 && ring < RING_PROFILE.length - 1) normal.negate();
        // There and back, so the pencil marks meet without a seam.
        const theta = (1 - Math.abs((2 * segment) / RING_SEGMENTS - 1)) * hub.radius * 3.4;
        builder.vertex({
          position: here,
          normal,
          colour,
          mark: [theta, ring * 0.5],
          light: [hub.light, -1]
        });
      }
    }
    builder.grid(first, RING_PROFILE.length, RING_SEGMENTS + 1, true);
  }

  for (const strut of layout.struts) {
    const a = layout.hubs[strut.a];
    const b = layout.hubs[strut.b];
    const from = toVector(a.direction);
    const to = toVector(b.direction);
    const arc = from.angleTo(to) * PLANET_RADIUS;
    const start = (a.radius * 0.9) / arc;
    const end = 1 - (b.radius * 0.9) / arc;
    const steps = Math.max(10, Math.ceil(arc * 3));
    const columns = 9;
    const first = builder.count;
    const colour = strutColour.clone().multiplyScalar(between(random, 0.92, 1.1));
    const phase = random() * 6;
    for (let step = 0; step <= steps; step += 1) {
      const t = start + ((end - start) * step) / steps;
      const up = slerpDirections(from, to, t).normalize();
      const ahead = slerpDirections(from, to, Math.min(1, t + 0.01)).normalize();
      const along = ahead.sub(up).normalize();
      const side = new Vector3().crossVectors(up, along).normalize();
      const fromEnd = Math.min(t - start, end - t) * arc;
      // Sockets at both ends, as in the drawing.
      const socket = fromEnd < 0.34 ? 1.42 : mix(1.42, 1, smoothstep(0.34, 0.42, fromEnd));
      const width = strut.width * socket * (1 + 0.06 * Math.sin(t * 14 + phase));
      const rise =
        mix(0.05, 0.21, ridgeFactor(latitudeOf([up.x, up.y, up.z]))) * mix(1, socket, 0.6);
      for (let column = 0; column < columns; column += 1) {
        const theta = mix(-0.25, Math.PI + 0.25, column / (columns - 1));
        const normal = side
          .clone()
          .multiplyScalar(Math.cos(theta))
          .addScaledVector(up, Math.sin(theta))
          .normalize();
        builder.vertex({
          position: up
            .clone()
            .multiplyScalar(PLANET_RADIUS + Math.sin(theta) * rise)
            .addScaledVector(side, Math.cos(theta) * width),
          normal,
          colour,
          mark: [t * arc, theta * 0.3],
          light: [a.light, b.light],
          along: (t - start) / (end - start)
        });
      }
    }
    builder.grid(first, steps + 1, columns, true);
  }

  return builder.build();
};

/** Glass of every hub: a shallow dome that glows when the hub is awake. */
export const createLensGeometry = (layout: PlanetLayout) => {
  const builder = new GeometryBuilder();
  const colour = new Color('#ffffff');
  for (const hub of layout.hubs) {
    const frame = tangentFrame(toVector(hub.direction));
    const rings = 6;
    const segments = 28;
    const first = builder.count;
    for (let ring = 0; ring <= rings; ring += 1) {
      const r = ring / rings;
      for (let segment = 0; segment <= segments; segment += 1) {
        const theta = (segment / segments) * Math.PI * 2;
        const radius = r * hub.radius * 0.585;
        const position = wrap(
          frame,
          Math.cos(theta) * radius,
          Math.sin(theta) * radius,
          hub.height * (0.12 + 0.5 * (1 - r * r))
        );
        const normal = frame.up
          .clone()
          .addScaledVector(frame.east, Math.cos(theta) * r * 0.75)
          .addScaledVector(frame.north, Math.sin(theta) * r * 0.75)
          .normalize();
        builder.vertex({
          position,
          normal,
          colour,
          mark: [Math.cos(theta) * r, Math.sin(theta) * r],
          light: [hub.light, -1]
        });
      }
    }
    builder.grid(first, rings + 1, segments + 1);
  }
  return builder.build();
};
