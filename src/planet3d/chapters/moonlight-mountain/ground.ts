import { AdditiveBlending, BackSide, Color, Group, IcosahedronGeometry, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import type { Direction, Kit } from '../../contracts';
import { PLANET_RADIUS } from '../../content/worldConfig';
import { between, createRandom } from '../../core/random';
import { windowed } from '../../render/arcWindow';
import { GeometryBuilder } from '../../render/GeometryBuilder';
import { lightingGlsl, wavesGlsl } from '../../render/inkMaterials';
import { LIGHT_SLOTS } from '../../render/worldUniforms';
import type { MountainLayout } from './layout';
import { frontGlsl, mirrorGlsl, surfaceUniforms, type MountainUniforms } from './mirror';
import { alongGround } from './plates';
import { palette } from './skin';

/** What a vertex of the ground belongs to; travels in `aLight.y`. */
const SLATE = 0;
const MIRROR = 1;
const LINE = 2;
const CRACK = 3;
/** Nothing rises above the running height inside this band. */
const PATH = 1.75;
const FLOOR = PLANET_RADIUS - 0.34;

const v = (d: Direction) => new Vector3(d[0], d[1], d[2]);

/**
 * Slabs of dark slate with pencil scratches, cracks that carry light, and cut
 * mirrors set into the slabs on the viewer's side. One mesh, one draw.
 */
const createGroundGeometry = ({ plates, mirrorOf, lightOf }: MountainLayout) => {
  const random = createRandom(405);
  const builder = new GeometryBuilder();
  const slates = palette.slate.map((hex) => new Color(hex));
  const edge = new Color(palette.slateEdge);
  const dark = new Color(palette.slateDark);
  const ink = new Color(palette.ink);
  const pane = palette.mirror.map((hex) => new Color(hex));

  plates.forEach(({ centre, outline }, index) => {
    const light = lightOf[index];
    const middle = v(centre);
    const [a, b] = alongGround(centre).map(v);
    const corners = outline.map(v);
    const nearest = Math.min(...corners.map((corner) => Math.abs(corner.z))) * PLANET_RADIUS;
    const across = corners.some((corner) => corner.z > 0) && corners.some((corner) => corner.z < 0);
    const top = PLANET_RADIUS + (across || nearest < PATH ? between(random, -0.03, 0) : between(random, -0.05, 0.13));
    // Flat like a cut stone, each slab tilted its own way.
    const slope = middle.clone().addScaledVector(a, between(random, -0.13, 0.13)).addScaledVector(b, between(random, -0.13, 0.13)).normalize();
    const tone = slates[Math.floor(random() * slates.length)].clone().multiplyScalar(between(random, 0.9, 1.1));

    const at = (direction: Vector3, height: number) => direction.clone().setLength(height);
    const mark = (p: Vector3) => [p.dot(a), p.dot(b)] as const;
    const put = (position: Vector3, normal: Vector3, colour: Color, kind: number, along = 0) =>
      builder.vertex({ position, normal, colour, mark: mark(position), light: [light, kind], along });
    const towards = (corner: Vector3, share: number) => middle.clone().lerp(corner, share);
    const normalAt = (corner: Vector3) => slope.clone().lerp(corner, 0.4).normalize();

    // Rings: [share of the way to the edge, height, colour].
    const holds = mirrorOf[index] >= 0;
    const inner = holds ? between(random, 0.66, 0.76) : 0.55;
    const rim = tone.clone().lerp(edge, 0.62);
    const rings = [
      { share: inner, height: top, colour: tone },
      { share: 0.93, height: top, colour: tone },
      { share: 0.965, height: top - 0.004, colour: rim },
      { share: 1, height: top - 0.045, colour: rim }
    ].map(({ share, height, colour }) =>
      corners.map((corner) => {
        const direction = towards(corner, share);
        return put(at(direction, height), normalAt(direction.clone().normalize()), colour, SLATE);
      })
    );
    const count = corners.length;
    const band = (low: number[], high: number[]) => {
      for (let i = 0; i < count; i += 1) {
        const j = (i + 1) % count;
        builder.triangle(low[i], high[i], high[j]);
        builder.triangle(low[i], high[j], low[j]);
      }
    };
    band(rings[0], rings[1]);
    band(rings[1], rings[2]);
    band(rings[2], rings[3]);
    // The side of the slab, down into the crack.
    const wall = (height: number, along: number) =>
      corners.map((corner) => put(at(corner, height), corner.clone().sub(middle).normalize().lerp(corner, 0.35).normalize(), dark, CRACK, along));
    band(wall(top - 0.045, 0), wall(FLOOR, 1));

    if (!holds) {
      const heart = put(at(middle, top), normalAt(middle), tone, SLATE);
      for (let i = 0; i < count; i += 1) builder.triangle(heart, rings[0][i], rings[0][(i + 1) % count]);
    } else {
      // An ink line, then a stone cut in facets around a point off its middle.
      const drawn = corners.map((corner) => put(at(towards(corner, inner), top), normalAt(middle), ink, LINE));
      const drawnIn = corners.map((corner) => put(at(towards(corner, inner - 0.045), top - 0.01), normalAt(middle), ink, LINE));
      band(drawnIn, drawn);
      const off = middle.clone().addScaledVector(a, between(random, -0.045, 0.045)).addScaledVector(b, between(random, -0.045, 0.045));
      const point = at(off, top + 0.03);
      for (let i = 0; i < count; i += 1) {
        const p = at(towards(corners[i], inner - 0.045), top - 0.01);
        const q = at(towards(corners[(i + 1) % count], inner - 0.045), top - 0.01);
        const face = p.clone().sub(point).cross(q.clone().sub(point)).normalize();
        face.lerp(slope, 0.35).addScaledVector(a, between(random, -0.05, 0.05)).addScaledVector(b, between(random, -0.05, 0.05)).normalize();
        const colour = pane[Math.floor(random() * pane.length)];
        const ids = [point, p, q].map((corner, k) => put(corner, face, colour, MIRROR, k ? 1 : 0));
        builder.triangle(ids[0], ids[1], ids[2]);
      }
    }

    // Pencil scratches: thin lines that wander from one side to another.
    const scratch = (from: Vector3, to: Vector3, width: number) => {
      const steps = 3;
      const line = Array.from({ length: steps + 1 }, (_, i) => {
        const p = from.clone().lerp(to, i / steps);
        if (i > 0 && i < steps) p.addScaledVector(a, between(random, -0.012, 0.012)).addScaledVector(b, between(random, -0.012, 0.012));
        return p.normalize();
      });
      const side = to.clone().sub(from).cross(middle).normalize();
      const pairs = line.map((p, i) => {
        const half = (width * (1 - 0.75 * Math.abs((i / steps) * 2 - 1)) + 0.003) / PLANET_RADIUS;
        return [half, -half].map((shift) => put(at(p.clone().addScaledVector(side, shift), top + 0.012), normalAt(p), ink, LINE, i / steps));
      });
      for (let i = 0; i < steps; i += 1) {
        builder.triangle(pairs[i][0], pairs[i][1], pairs[i + 1][0]);
        builder.triangle(pairs[i][1], pairs[i + 1][1], pairs[i + 1][0]);
      }
    };
    const onEdge = (share: number) => {
      const place = random() * count;
      const i = Math.floor(place);
      return towards(corners[i].clone().lerp(corners[(i + 1) % count], place - i), share);
    };
    for (let i = 0; i < (holds ? 2 : 5); i += 1) {
      const from = onEdge(0.94);
      if (holds) scratch(from, from.clone().lerp(middle, 0.22).lerp(onEdge(0.86), 0.25), 0.014);
      else scratch(from, i < 2 ? onEdge(0.94) : from.clone().lerp(middle, between(random, 0.3, 0.8)), between(random, 0.01, 0.02));
    }
  });
  return builder.build();
};

export const createGround = ({ uniforms, disposer }: Kit, own: MountainUniforms, layout: MountainLayout) => {
  const node = new Group();
  const geometry = disposer.add(createGroundGeometry(layout));
  const plates = new Mesh(
    geometry,
    disposer.add(
      new ShaderMaterial({
        name: 'mountain-ground',
        vertexColors: true,
        uniforms: surfaceUniforms(uniforms, own),
        vertexShader: /* glsl */ `
          uniform float uLight[${LIGHT_SLOTS}];
          attribute vec2 aLight; attribute vec2 aMark; attribute float aAlong;
          varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec3 vLocal; varying vec2 vMark;
          varying float vLight; varying float vKind; varying float vAlong;
          void main() {
            vec4 world = modelMatrix * vec4(position, 1.0);
            vWorld = world.xyz; vLocal = position; vMark = aMark; vColour = color; vAlong = aAlong; vKind = aLight.y;
            vLight = uLight[int(aLight.x + 0.5)];
            vNormalW = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * world;
          }`,
        fragmentShader: /* glsl */ `
          ${lightingGlsl}
          ${wavesGlsl}
          ${mirrorGlsl}
          ${frontGlsl}
          uniform sampler2D uDetail; uniform sampler2D uPatina; uniform vec3 uCore;
          varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec3 vLocal; varying vec2 vMark;
          varying float vLight; varying float vKind; varying float vAlong;
          void main() {
            vec3 n = normalize(vNormalW);
            vec3 view = normalize(cameraPosition - vWorld);
            vec3 r = reflect(-view, n);
            float wave = lightWaves(normalize(vLocal));
            vec2 run = runningLight(vWorld);
            float light = vLight * run.y;
            vec3 colour;
            if (vKind < 0.5) {
              vec3 marks = texture2D(uDetail, vMark * 0.3).rgb;
              vec3 fine = texture2D(uDetail, vMark.yx * 0.62 + 0.31).rgb;
              float blot = texture2D(uPatina, vMark * 0.075).r;
              vec3 albedo = vColour * (0.78 + blot * 0.42) * (1.0 - marks.x * 0.30 - fine.y * 0.14);
              albedo *= 1.0 + 0.30 * light + 0.18 * uProgress;
              colour = pencilLight(albedo, n, view, marks);
              // Polished by the wind: it hints at the moon and at whoever runs on it.
              float moon = acos(clamp(dot(r, uMoonDir), -1.0, 1.0));
              colour += uMoonlight * exp(-moon * moon * 9.0) * (0.05 + 0.03 * uMoonBeat) * (1.0 - marks.x * 0.6);
              colour = mix(colour, uHeroTint * 0.62, heroIn(vWorld, r) * 0.22);
              colour += uCore * (wave * 0.30 + run.x * 0.22 + light * 0.018);
            } else if (vKind < 1.5) {
              vec3 marks = texture2D(uDetail, vMark * 0.42).rgb;
              vec3 seen = mirrored(vWorld, r, 0.20);
              // Asleep: smoked glass, a thin memory of the sky. Awake: a mirror.
              float open = smoothstep(vAlong * 0.55, vAlong * 0.55 + 0.45, light);
              vec3 smoked = vColour * vec3(0.20, 0.27, 0.30) + seen * 0.20;
              vec3 clear = seen * (0.55 + vColour * 0.62) + uCore * (0.05 + 0.05 * uMoonBeat);
              colour = mix(smoked, clear, open) * (1.04 - marks.x * 0.22);
              float bar = vMark.x + vMark.y * 0.6 + vWorld.x * 0.35;
              bar = abs(fract(bar * 0.42) - 0.5);
              colour += (uSkyGlow * 0.5 + 0.3) * (smoothstep(0.055, 0.035, bar) + smoothstep(0.012, 0.004, abs(bar - 0.10))) * (0.07 + 0.16 * open) * (1.0 - marks.x * 0.5);
              colour += uCore * (wave * 0.45 + run.x * 0.7);
              colour += uCore * open * exp(-(1.0 - vAlong) * 9.0) * (0.22 + 0.14 * uMoonBeat);
            } else if (vKind < 2.5) {
              // Ink, until light runs through it.
              float open = smoothstep(vAlong * 0.6, vAlong * 0.6 + 0.4, light);
              colour = mix(vColour, uCore * (0.34 + 0.16 * uMoonBeat), open * 0.62) + uCore * (wave * 0.5 + run.x * 0.5);
            } else {
              colour = mix(vColour * (0.55 - 0.35 * vAlong), uCore * (0.30 + 0.22 * uMoonBeat + 0.18 * vAlong), light * 0.85);
              colour += uCore * (wave * 0.8 + run.x);
            }
            gl_FragColor = vec4(colour, 1.0);
          }`
      })
    )
  );

  // Seen at the bottom of the cracks: dark, until the mountain wakes.
  const deep = new Mesh(
    disposer.add(new SphereGeometry(FLOOR, 40, 24)),
    disposer.add(
      new ShaderMaterial({
        name: 'mountain-deep',
        uniforms: { uProgress: uniforms.uProgress, uCore: own.uCore, uMoonBeat: own.uMoonBeat },
        vertexShader: `void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uProgress; uniform float uMoonBeat; uniform vec3 uCore;
          void main() { gl_FragColor = vec4(vec3(0.010, 0.022, 0.030) + uCore * uProgress * (0.24 + 0.12 * uMoonBeat), 1.0); }`
      })
    )
  );

  // A breath of cold air around the ball, painted right after the sky.
  const air = new Mesh(
    disposer.add(new IcosahedronGeometry(PLANET_RADIUS * 1.2, 4)),
    disposer.add(
      new ShaderMaterial({
        name: 'mountain-air',
        side: BackSide,
        depthTest: false,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uAtmosphere: uniforms.uAtmosphere, uProgress: uniforms.uProgress, uMoonBeat: own.uMoonBeat, uRimDir: uniforms.uRimDir },
        vertexShader: `
          varying vec3 vWorld;
          void main() { vec4 world = modelMatrix * vec4(position, 1.0); vWorld = world.xyz; gl_Position = projectionMatrix * viewMatrix * world; }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uAtmosphere; uniform vec3 uRimDir; uniform float uProgress; uniform float uMoonBeat;
          varying vec3 vWorld;
          void main() {
            vec3 ray = normalize(vWorld - cameraPosition);
            float closest = length(cross(cameraPosition, ray)) / ${PLANET_RADIUS.toFixed(1)};
            float shell = clamp((1.18 - closest) / 0.18, 0.0, 1.0);
            vec3 at = normalize(cameraPosition - ray * dot(cameraPosition, ray));
            float side = 0.5 + 0.5 * smoothstep(-0.4, 0.9, dot(at, uRimDir));
            gl_FragColor = vec4(uAtmosphere * pow(shell, 2.6) * (0.16 + 0.16 * uProgress + 0.03 * uMoonBeat) * side, 1.0);
          }`
      })
    )
  );
  air.renderOrder = -4;

  node.add(plates, deep, air);
  for (const child of node.children) child.frustumCulled = false;
  const arc = windowed(geometry);
  return { node, showArc: (travel: number, whole: boolean) => arc.show(travel, whole) };
};
