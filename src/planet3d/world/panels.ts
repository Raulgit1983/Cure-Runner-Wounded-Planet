import { BufferAttribute, BufferGeometry, Color, ShaderMaterial, Vector3 } from 'three';
import { PLANET_RADIUS, type PlanetPalette } from '../content/worldConfig';
import { createRandom } from '../core/random';
import { lightingGlsl, wavesGlsl } from '../render/inkMaterials';
import { LIGHT_SLOTS, type WorldUniforms } from '../render/worldUniforms';
import type { PlanetLayout } from './planetLayout';
import { tangentFrame, toVector } from './surface';

/** Half of the slit between two panels; the core shines through it. */
const PANEL_INSET = 0.27;
const SKIRT_DEPTH = 0.42;
const SUBDIVISIONS = 14;
const FAR_EDGE = 50;

/** Point of the unit sphere at the given offsets from two great circles. */
const cornerBetween = (n1: Vector3, d1: number, n2: Vector3, d2: number, near: Vector3) => {
  const c = n1.dot(n2);
  const scale = 1 / (1 - c * c);
  const base = n1
    .clone()
    .multiplyScalar((d1 - d2 * c) * scale)
    .addScaledVector(n2, (d2 - d1 * c) * scale);
  const line = new Vector3().crossVectors(n1, n2).normalize();
  if (line.dot(near) < 0) line.negate();
  return base.addScaledVector(line, Math.sqrt(Math.max(0, 1 - base.lengthSq())));
};

export const createPanelGeometry = (layout: PlanetLayout) => {
  const random = createRandom(77);
  const positions: number[] = [];
  const edges: number[] = [];
  const marks: number[] = [];
  const lights: number[] = [];
  const hubDistances: number[] = [];
  const hubLights: number[] = [];
  const walls: number[] = [];
  const seeds: number[] = [];
  const indices: number[] = [];

  for (const panel of layout.panels) {
    const seed = random();
    const frame = tangentFrame(toVector(panel.centre), random() * Math.PI * 2);
    const hubs = [0, 1, 2, 3].map((slot) => layout.hubs[panel.hubs[slot] ?? panel.hubs[0]]);
    const hubDirections = hubs.map((hub) => toVector(hub.direction));

    for (const triangle of panel.triangles) {
      const corners = triangle.hubs.map((hub) => toVector(layout.hubs[hub].direction));
      const inset = PANEL_INSET / PLANET_RADIUS;
      const planes = [0, 1, 2].map((side) =>
        new Vector3().crossVectors(corners[side], corners[(side + 1) % 3]).normalize()
      );
      const offsets = triangle.open.map((open) => (open ? 0 : inset));
      const inner = [0, 1, 2].map((corner) => {
        const previous = (corner + 2) % 3;
        return cornerBetween(
          planes[previous],
          offsets[previous],
          planes[corner],
          offsets[corner],
          corners[corner]
        );
      });

      const push = (direction: Vector3, wall: number) => {
        const point = direction
          .clone()
          .normalize()
          .multiplyScalar(PLANET_RADIUS - wall * SKIRT_DEPTH);
        positions.push(point.x, point.y, point.z);
        for (let side = 0; side < 3; side += 1) {
          edges.push(
            triangle.open[side]
              ? FAR_EDGE
              : (direction.clone().normalize().dot(planes[side]) - offsets[side]) * PLANET_RADIUS
          );
        }
        marks.push(point.dot(frame.east), point.dot(frame.north));
        lights.push(panel.light);
        for (let slot = 0; slot < 4; slot += 1) {
          hubDistances.push(
            slot < panel.hubs.length
              ? direction.angleTo(hubDirections[slot]) * PLANET_RADIUS - hubs[slot].radius
              : FAR_EDGE
          );
          hubLights.push(hubs[slot].light);
        }
        walls.push(wall);
        seeds.push(seed);
        return positions.length / 3 - 1;
      };

      const row: number[][] = [];
      for (let i = 0; i <= SUBDIVISIONS; i += 1) {
        row.push([]);
        for (let j = 0; j <= SUBDIVISIONS - i; j += 1) {
          const u = i / SUBDIVISIONS;
          const v = j / SUBDIVISIONS;
          const direction = inner[0]
            .clone()
            .multiplyScalar(1 - u - v)
            .addScaledVector(inner[1], u)
            .addScaledVector(inner[2], v);
          row[i].push(push(direction, 0));
        }
      }
      for (let i = 0; i < SUBDIVISIONS; i += 1) {
        for (let j = 0; j < SUBDIVISIONS - i; j += 1) {
          indices.push(row[i][j], row[i + 1][j], row[i][j + 1]);
          if (j < SUBDIVISIONS - i - 1) {
            indices.push(row[i + 1][j], row[i + 1][j + 1], row[i][j + 1]);
          }
        }
      }

      // Walls that give each panel real thickness down to the light.
      for (let side = 0; side < 3; side += 1) {
        if (triangle.open[side]) continue;
        const from = inner[side];
        const to = inner[(side + 1) % 3];
        let previous: [number, number] | null = null;
        for (let step = 0; step <= SUBDIVISIONS; step += 1) {
          const direction = from.clone().lerp(to, step / SUBDIVISIONS);
          const current: [number, number] = [push(direction, 0), push(direction, 1)];
          if (previous) {
            indices.push(previous[0], previous[1], current[0]);
            indices.push(current[0], previous[1], current[1]);
          }
          previous = current;
        }
      }
    }
  }

  const geometry = new BufferGeometry();
  const set = (name: string, values: number[], size: number) =>
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
  set('position', positions, 3);
  set('aEdge', edges, 3);
  set('aMark', marks, 2);
  set('aLightIndex', lights, 1);
  set('aHubDistance', hubDistances, 4);
  set('aHubLight', hubLights, 4);
  set('aWall', walls, 1);
  set('aSeed', seeds, 1);
  geometry.setIndex(indices);
  return geometry;
};

export const createPanelMaterial = (uniforms: WorldUniforms, palette: PlanetPalette) =>
  new ShaderMaterial({
    name: 'planet3d-panel',
    uniforms: {
      ...uniforms,
      uPanel: { value: new Color(palette.panel) },
      uPanelDeep: { value: new Color(palette.panelDeep) },
      uPanelAwake: { value: new Color(palette.panelAwake) },
      uRust: { value: new Color(palette.rust) },
      uInk: { value: new Color(palette.ink) },
      uCore: { value: new Color(palette.core) }
    },
    vertexShader: /* glsl */ `
      uniform float uLight[${LIGHT_SLOTS}];
      attribute vec3 aEdge;
      attribute vec2 aMark;
      attribute float aLightIndex;
      attribute vec4 aHubDistance;
      attribute vec4 aHubLight;
      attribute float aWall;
      attribute float aSeed;
      varying vec3 vWorld;
      varying vec3 vLocal;
      varying vec3 vEdge;
      varying vec2 vMark;
      varying vec4 vHubDistance;
      varying vec4 vHubLight;
      varying float vLight;
      varying float vWall;
      varying float vSeed;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vLocal = position;
        vEdge = aEdge;
        vMark = aMark;
        vHubDistance = aHubDistance;
        vHubLight = vec4(
          uLight[int(aHubLight.x + 0.5)], uLight[int(aHubLight.y + 0.5)],
          uLight[int(aHubLight.z + 0.5)], uLight[int(aHubLight.w + 0.5)]
        );
        vLight = uLight[int(aLightIndex + 0.5)];
        vWall = aWall;
        vSeed = aSeed;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      ${lightingGlsl}
      ${wavesGlsl}
      uniform sampler2D uDetail;
      uniform sampler2D uPatina;
      uniform vec3 uPanel;
      uniform vec3 uPanelDeep;
      uniform vec3 uPanelAwake;
      uniform vec3 uRust;
      uniform vec3 uInk;
      uniform vec3 uCore;
      varying vec3 vWorld;
      varying vec3 vLocal;
      varying vec3 vEdge;
      varying vec2 vMark;
      varying vec4 vHubDistance;
      varying vec4 vHubLight;
      varying float vLight;
      varying float vWall;
      varying float vSeed;

      void main() {
        vec3 up = normalize(vWorld);
        vec3 localUp = normalize(vLocal);
        vec3 view = normalize(cameraPosition - vWorld);
        float hubGlow = dot(vHubLight, exp(-max(vHubDistance, 0.0) * 1.05));

        if (vWall > 0.001) {
          // The cut of the panel: lit from below by the heart.
          float depth = vWall;
          vec3 cut = uPanelDeep * 0.22;
          vec3 heat = uCore * (0.10 + 0.85 * vLight + 0.35 * hubGlow) * (0.25 + depth);
          gl_FragColor = vec4(cut + heat * (0.75 + 0.25 * uPulse), 1.0);
          return;
        }

        vec3 marks = texture2D(uDetail, vMark * 0.34 + vSeed).rgb;
        vec3 fine = uPlain < 0.5 ? texture2D(uDetail, vMark.yx * 0.71 - vSeed).rgb : marks;
        vec3 patina = texture2D(uPatina, vMark * 0.085 + vSeed * 3.0).rgb;
        vec3 patches = uPlain < 0.5 ? texture2D(uPatina, vMark.yx * 0.21 - vSeed * 2.0).rgb : patina.brg;

        float edge = min(vEdge.x, min(vEdge.y, vEdge.z));
        float hubEdge = min(min(vHubDistance.x, vHubDistance.y), min(vHubDistance.z, vHubDistance.w));
        float hand = (patches.r - 0.5) * 0.07;

        // Coloured pencil over a pale wash.
        vec3 asleep = mix(uPanelDeep, uPanel, 0.35 + patina.r * 0.75);
        vec3 awake = mix(uPanel, uPanelAwake, 0.45 + patina.r * 0.75);
        vec3 albedo = mix(asleep, awake, vLight);
        float rust = smoothstep(0.40, 0.66, patina.g * 0.72 + patches.g * 0.28) * (0.35 + 1.3 * marks.x);
        albedo = mix(albedo, uRust, min(rust, 1.0) * mix(0.78, 0.55, vLight));
        float chalk = smoothstep(0.42, 0.68, patina.b * 0.6 + patches.b * 0.4) * (0.15 + fine.x);
        albedo = mix(albedo, vec3(0.86, 0.93, 0.84), min(chalk, 1.0) * 0.6);
        albedo *= 1.0 - marks.x * 0.26;
        albedo *= 0.95 + (marks.z - 0.5) * 0.10;

        // Pencil shading that gathers where the panel meets its frame.
        float gather = 1.0 - smoothstep(0.0, 1.15, min(edge, hubEdge) * 0.62 + (marks.x - 0.4) * 0.5);
        albedo *= 1.0 - gather * (0.20 + 0.50 * fine.y);
        // Tight contact shade right under struts and rings.
        albedo *= 1.0 - 0.38 * exp(-max(min(edge, hubEdge), 0.0) * 6.0);

        // Pressed-in rim: the surface tilts just before the slit.
        vec3 n = up;
        vec3 colour = pencilLight(albedo, n, view, vec3(marks.x, fine.y, marks.z));

        // Ink line, uneven like a hand-drawn one.
        float line = 1.0 - smoothstep(0.030, 0.062, edge + hand);
        colour = mix(colour, uInk, line * 0.92);

        // Waking: green light seeps in from the hubs and the slits.
        float seep = exp(-max(edge, 0.0) * 2.1);
        vec3 glow = uCore * hubGlow * (0.22 + 0.10 * uPulse) * (0.70 + 0.5 * patina.b);
        glow += uCore * vLight * seep * 0.26;
        glow += uCore * vLight * 0.02;
        glow *= 1.0 - marks.x * 0.35;
        colour += glow * (1.0 - line * 0.7);
        colour += uCore * lightWaves(localUp) * (0.5 + marks.x * 0.5);

        // The finale: every panel shines from inside, the ink stays ink.
        float passed = gloryPassed(vWorld);
        colour += (albedo * 0.24 + uCore * uCore * (0.10 + 0.07 * uPulse + 0.20 * exp(-max(hubEdge, 0.0) * 0.8))) * passed * (1.0 - line);
        colour += uCore * gloryRing(vWorld) * (0.55 + marks.x * 0.4) * (1.0 - line * 0.6);

        // Air between us and the curve of the planet.
        float haze = pow(1.0 - clamp(dot(up, view), 0.0, 1.0), 3.4);
        colour = mix(colour, uAtmosphere * 0.9, haze * 0.55);
        gl_FragColor = vec4(colour, 1.0);
      }
    `
  });
