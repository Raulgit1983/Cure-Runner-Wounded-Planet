import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Matrix4,
  Mesh,
  type PerspectiveCamera,
  PlaneGeometry,
  Points,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector3
} from 'three';
import { PLANET_RADIUS } from '../../content/worldConfig';
import type { Direction, Kit, World } from '../../contracts';
import { between, clamp01, createRandom, mix, smoothstep } from '../../core/random';
import { trackPose } from '../../core/trackSpace';
import { standOnTrack } from '../../world/standOnTrack';
import { createInkHullMaterial, lightingGlsl, wavesGlsl } from '../../render/inkMaterials';
import { bow, mixInk, ToyBuilder } from '../../render/toy';
import { createMoodBlender, LIGHT_SLOTS, WAVE_SLOTS } from '../../render/worldUniforms';
import { createSky } from '../../world/sky';
import { COIL } from './bodyCurve';
import { moods } from './skin';

/**
 * The far shore of the forest: a tongue of earth where the hero stands, dark
 * still water all around it and Chomper rising from the water. Two trees and
 * some grass at the left, as in the drawn arena of the 2D game. Each note that
 * comes back wakes a few tufts and mushrooms, and the sky opens a little more.
 */
const LIGHTS = 24;
const WAVE_SECONDS = 2.4;
const WAVE_SPEED = 0.62;

/** Shape of the shore, shared by the shader and by whatever stands on it. */
const shoreGlsl = /* glsl */ `
  // The ball unrolled from the hero's feet: x along the path, y towards the viewer.
  vec2 unrolled(vec3 world) {
    vec3 up = normalize(world);
    float away = acos(clamp(up.y, -1.0, 1.0));
    return up.xz * (away / max(1e-4, length(up.xz))) * ${PLANET_RADIUS.toFixed(1)};
  }
  // Above 0 on land.
  float shore(vec2 at, float wobble) {
    vec2 a = (at - vec2(-3.7, -0.75)) / vec2(5.5, 3.35);
    vec2 b = (at - vec2(-6.5, -4.2)) / vec2(6.5, 3.0);
    return max(1.0 - length(a), 0.9 * (1.0 - length(b))) + (wobble - 0.5) * 0.24;
  }
`;

const createShore = ({ uniforms, disposer, detail }: Kit) => {
  const ball = disposer.add(new SphereGeometry(PLANET_RADIUS, detail === 'full' ? 96 : 64, detail === 'full' ? 56 : 36));
  return new Mesh(
    ball,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-chomper-shore',
        uniforms: { ...uniforms, uCoil: { value: new Vector3(...COIL).setY(0) } },
        vertexShader: /* glsl */ `
          varying vec3 vWorld; varying vec3 vNormalW;
          void main() {
            vec4 world = modelMatrix * vec4(position, 1.0);
            vWorld = world.xyz; vNormalW = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * world;
          }`,
        // Between two dashes the pen has no width, and its two edges would be one.
        fragmentShader: /* glsl */ `
          ${lightingGlsl}
          ${wavesGlsl}
          ${shoreGlsl}
          uniform sampler2D uDetail; uniform sampler2D uPatina; uniform vec3 uCoil;
          uniform vec3 uSkyLow; uniform vec3 uSkyMid; uniform vec3 uSkyGlow;
          varying vec3 vWorld; varying vec3 vNormalW;
          // Rings that widen slowly on the water, like pencil circles.
          float rings(float away, float seed) {
            float sum = 0.0;
            for (int i = 0; i < 3; i++) {
              float age = fract(uTime * 0.11 + float(i) / 3.0 + seed);
              float line = abs(away - (0.7 + age * 3.4));
              sum += (1.0 - smoothstep(0.012, 0.055, line)) * (1.0 - age) * smoothstep(0.0, 0.12, age);
            }
            return sum;
          }
          // Level dashes, each row on its own: how a pencil says "still water".
          float dashes(vec2 at, float rows, float seed) {
            float bent = at.y * rows + 0.16 * sin(at.x * 0.9 + at.y * 1.7) + 0.05 * sin(uTime * 0.6 + at.x * 1.4);
            float row = floor(bent);
            float chance = fract(sin(row * 12.9898 + seed) * 43758.5453);
            float along_ = fract(at.x * (0.16 + 0.10 * chance) + chance * 7.0 + uTime * 0.006 * (chance - 0.5));
            float reach = 0.22 + 0.4 * fract(chance * 17.0);
            float taper = smoothstep(0.0, reach * 0.5, along_) * (1.0 - smoothstep(reach * 0.5, reach, along_));
            float away = abs(fract(bent) - 0.5);
            float pen = max(fwidth(bent) * 0.8 + 0.035 * taper, 0.0001);
            return (1.0 - smoothstep(pen * 0.3, pen, away)) * taper * (1.0 - smoothstep(0.35, 0.9, fwidth(bent)));
          }
          void main() {
            vec3 n = normalize(vNormalW);
            vec3 view = normalize(cameraPosition - vWorld);
            vec2 at = unrolled(vWorld);
            float cloud = texture2D(uPatina, at * 0.055).r;
            float land = shore(at, texture2D(uPatina, at * 0.11 + 0.4).g);
            vec3 marks = texture2D(uDetail, vec2(at.x * 0.10, at.y * 0.52)).rgb;
            vec3 fine = uPlain < 0.5 ? texture2D(uDetail, vec2(at.x * 0.23 + 0.3, at.y * 1.1)).rgb : marks;

            // Water: nearly black, with long level strokes that drift.
            float swell = texture2D(uDetail, vec2(at.x * 0.06 + uTime * 0.004, at.y * 0.33 + 0.02 * sin(uTime * 0.5 + at.x))).r;
            float glance = pow(clamp(1.0 - dot(n, view), 0.0, 1.0), 2.2);
            vec3 water = mix(vec3(0.010, 0.030, 0.050), vec3(0.030, 0.085, 0.115), cloud * 0.8);
            vec3 sky = mix(uSkyMid, uSkyLow, clamp(glance * 1.6, 0.0, 1.0));
            water += sky * (0.04 + 0.72 * glance) * (0.7 + 0.6 * cloud);
            water += (sky * 0.16 + 0.004) * smoothstep(0.30, 0.75, swell) * (0.35 + 0.65 * fine.x);
            water += (sky * 0.75 + 0.02) * max(dashes(at, 1.5, 3.0), 0.7 * dashes(at, 2.7, 8.0));
            float coil = length(vec2(at.x - uCoil.x, at.y - uCoil.z));
            water *= mix(0.42, 1.0, smoothstep(0.35, 1.5, coil));
            water += (sky * 0.9 + 0.05) * rings(coil, 0.0);

            // Earth: the path band of the forest, always lighter than the rest.
            vec3 earth = mix(vec3(0.030, 0.075, 0.095), vec3(0.055, 0.125, 0.140), smoothstep(0.3, 0.7, cloud));
            earth = mix(earth, vec3(0.085, 0.165, 0.170), (1.0 - smoothstep(0.2, 1.3, abs(at.y))) * 0.75);
            earth *= 1.0 - fine.x * 0.34;
            earth = pencilLight(earth, n, view, fine) * 1.25;

            float ashore = smoothstep(-0.006, 0.010, land);
            vec3 colour = mix(water, earth, ashore);
            // One ink line round the land and one of foam outside it.
            float pen = fwidth(land) * 1.2 + 0.006;
            colour *= 1.0 - 0.75 * (1.0 - smoothstep(pen * 0.4, pen * 1.6, abs(land - 0.004)));
            float foam = -0.055 - 0.02 * sin(uTime * 0.7 + at.x * 1.3);
            colour += (sky * 0.5 + 0.03) * (1.0 - smoothstep(pen * 0.3, pen * 1.3, abs(land - foam))) * (0.5 + 0.5 * marks.x);

            // Two still pools of light: under the hero, and where Chomper rises.
            float hero = length(at);
            colour *= 1.0 + 0.85 * exp(-hero * hero * 0.55);
            colour += vec3(0.05, 0.11, 0.12) * exp(-coil * coil * 0.12) * (1.0 - ashore) * 0.55;
            float wave = lightWaves(normalize(vWorld));
            colour += (uSkyGlow * 0.5 + vec3(0.22, 0.20, 0.12)) * wave * (0.55 + 0.45 * marks.x);
            colour += uSkyGlow * gloryRing(vWorld) * 0.5;
            gl_FragColor = vec4(colour, 1.0);
          }`
      })
    )
  );
};

/** Everything that stands on the shore, in one drawing: two draws with its ink. */
const createGrowth = ({ uniforms, disposer }: Kit) => {
  const builder = new ToyBuilder();
  const random = createRandom(31);
  const lights: Direction[] = [];
  const turn = new Matrix4();
  const spin = new Quaternion();
  const up = new Vector3();

  /** Places a piece built standing at the origin on the unrolled ball. */
  const rooted = (x: number, s: number, build: (at: (px: number, py: number, pz: number) => Vector3) => void) => {
    const away = Math.hypot(x, s);
    const share = Math.sin(away / PLANET_RADIUS) / away;
    up.set(x * share, Math.cos(away / PLANET_RADIUS), s * share).normalize();
    spin.setFromUnitVectors(new Vector3(0, 1, 0), up);
    turn.compose(up.clone().multiplyScalar(PLANET_RADIUS), spin, new Vector3(1, 1, 1));
    build((px, py, pz) => new Vector3(px, py, pz).applyMatrix4(turn));
  };
  const nextLight = (x: number, s: number) => {
    const slot = lights.length;
    if (slot >= LIGHTS) return -1;
    rooted(x, s, (at) => lights.push(at(0, 0, 0).normalize().toArray() as unknown as Direction));
    return slot;
  };

  /** Long blades that lean apart, like the zigzag at the foot of the 2D arena. */
  const tuft = (x: number, s: number, tall: number, blades: number) => {
    const slot = nextLight(x, s);
    builder.light = [slot, slot];
    rooted(x, s, (at) => {
      for (let i = 0; i < blades; i += 1) {
        const lean = (i / Math.max(1, blades - 1) - 0.5) * 1.5 + between(random, -0.12, 0.12);
        const high = tall * (1 - Math.abs(lean) * 0.42) * between(random, 0.8, 1.1);
        const z = between(random, -0.16, 0.16);
        builder.sway = 0.5;
        builder.loft({
          path: bow(at(lean * 0.12, -0.12, z), at(lean * 0.3, high * 0.6, z), at(lean * 0.62, high, z * 1.6), 5),
          profile: (t) => [t > 0.98 ? 0.004 : tall * 0.075 * (1 - t * 0.8) * (0.7 + t), t > 0.98 ? 0.004 : 0.035],
          sides: 4,
          paint: (t) => mixInk('#12303a', '#4f9189', t * 1.05)
        });
      }
    });
    builder.sway = 0;
    builder.light = [-1, -1];
  };
  /** Small mushrooms whose caps light up. */
  const mushrooms = (x: number, s: number, count: number, size: number) => {
    const slot = nextLight(x, s);
    for (let i = 0; i < count; i += 1) {
      const high = size * between(random, 0.6, 1.25);
      rooted(x + (i - count / 2) * size * 0.75, s + between(random, -0.22, 0.22), (at) => {
        builder.light = [-1, -1];
        builder.loft({ path: [at(0, -0.08, 0), at(0.03, high * 0.6, 0), at(0.0, high, 0)], profile: () => [size * 0.13, size * 0.13], sides: 6, paint: '#8c938a' });
        builder.light = [slot, slot];
        builder.loft({
          path: [at(0, high * 0.82, 0), at(0, high * 0.95, 0), at(0, high * 1.18, 0), at(0, high * 1.32, 0)],
          profile: (t) => {
            const r = [0.4, 0.44, 0.3, 0.02][Math.round(t * 3)] * size;
            return [r, r];
          },
          sides: 8,
          cap: true,
          paint: (t) => mixInk('#2b5a60', '#7fc4b0', t)
        });
      });
    }
    builder.light = [-1, -1];
  };
  const stone = (x: number, s: number, size: number) =>
    rooted(x, s, (at) =>
      builder.block({ a: size, b: size * 0.55, c: size * 0.75, n: 2.6 }, 2, (p) => mixInk('#1d3340', '#5f7f86', 0.35 + (p.y / size) * 0.7), at(0, size * 0.12, 0))
    );
  /** The cloud-topped tree of his forest sheet. */
  const tree = (x: number, s: number, tall: number, lean: number) => {
    rooted(x, s, (at) => {
      builder.loft({
        path: bow(at(0, -0.3, 0), at(-lean * 0.3, tall * 0.55, 0), at(lean, tall, 0), 7),
        profile: (t) => {
          const w = tall * along([0.15, 0.085, 0.07, 0.062, 0.066, 0.08, 0.11], t);
          return [w, w];
        },
        sides: 9,
        paint: (t, theta) => mixInk('#2b2a35', '#6b5a58', 0.35 + 0.4 * Math.cos(theta * 3) + t * 0.15)
      });
      for (const side of [-1, 1]) {
        builder.loft({
          path: bow(at(lean * 0.5, tall * 0.62, 0), at(lean + side * tall * 0.12, tall * 0.76, 0.1), at(lean + side * tall * 0.27, tall * 0.98, 0.1), 5),
          profile: (t) => [tall * 0.045 * (1 - t * 0.6), tall * 0.045 * (1 - t * 0.6)],
          sides: 6,
          paint: '#4a4148'
        });
      }
      const leaf = (dx: number, dy: number, dz: number, a: number, b: number, tone: number) =>
        builder.block({ a: a * tall, b: b * tall, c: a * tall * 0.75, n: 2.3 }, 4, (p) => mixInk('#143038', '#3f8078', tone + (p.y / (b * tall)) * 0.42), at(lean + dx * tall, tall * (1.06 + dy), dz * tall));
      leaf(-0.3, -0.02, 0.02, 0.27, 0.17, 0.4);
      leaf(0.3, -0.03, 0.06, 0.24, 0.15, 0.32);
      leaf(0.02, 0.13, -0.04, 0.32, 0.21, 0.5);
      leaf(0.05, -0.04, 0.18, 0.22, 0.13, 0.42);
    });
  };

  // From the hero outwards: that is the order in which they wake.
  mushrooms(-1.35, -1.0, 3, 0.3);
  tuft(1.15, -1.75, 0.8, 4);
  tuft(-2.5, 3.1, 0.6, 5);
  mushrooms(-0.5, 1.75, 3, 0.24);
  tuft(-2.6, -1.4, 1.15, 5);
  mushrooms(-2.45, 2.0, 2, 0.34);
  tuft(-0.3, -2.7, 1.0, 5);
  tuft(-4.9, 1.6, 0.95, 5);
  mushrooms(-3.1, -2.4, 4, 0.36);
  tuft(-4.5, -1.7, 1.7, 6);
  tuft(0.4, 2.35, 0.55, 4);
  tuft(-3.9, 2.2, 1.0, 5);
  mushrooms(-4.7, 0.9, 3, 0.4);
  tuft(-5.6, 0.2, 1.5, 6);
  tuft(-1.7, -3.6, 1.35, 6);
  tuft(5.9, -4.3, 1.2, 5);
  tuft(4.9, 3.6, 0.95, 5);
  tuft(5.6, 3.1, 0.7, 4);
  tuft(-6.4, -2.2, 1.6, 6);
  mushrooms(-5.9, 2.0, 3, 0.42);
  tuft(2.0, -5.6, 1.3, 5);
  tuft(-2.2, 6.2, 1.0, 5);
  tuft(-7.0, 1.6, 1.3, 5);
  tuft(1.6, 7.6, 0.9, 5);
  // The near edge of the land, along the foot of an upright picture.
  tuft(-1.15, 4.0, 0.85, 6);
  mushrooms(0.15, 3.7, 4, 0.3);
  tuft(1.35, 4.15, 0.7, 5);
  tuft(2.95, 3.35, 0.95, 6);
  mushrooms(3.75, 3.75, 3, 0.32);
  tree(-3.7, -3.6, 4.6, 0.35);
  tree(-6.2, -2.9, 3.6, -0.4);
  tree(-1.6, -6.4, 3.1, 0.3);
  for (const [x, s, size] of [[1.65, 0.95, 0.24], [1.95, 1.2, 0.15], [1.75, -1.05, 0.2], [-0.9, 2.3, 0.26], [-1.3, 2.55, 0.16], [3.2, 5.2, 0.4], [3.75, 5.5, 0.24], [-3.0, 3.4, 0.3], [6.4, -0.6, 0.35], [0.2, 9.0, 0.45], [0.75, 4.1, 0.3], [2.3, 3.75, 0.26], [-0.55, 4.35, 0.2]] as const) stone(x, s, size);

  const geometry = builder.build();
  disposer.add(geometry.body);
  disposer.add(geometry.hull);
  const sway = { value: 0.1 };
  const swayGlsl = /* glsl */ `
    attribute float aSway; attribute float aAlong; uniform float uSway;
    vec3 swayed(vec3 p) {
      float bend = aSway * aAlong * aAlong * uSway;
      return p + bend * vec3(sin(uTime * 0.9 + p.z * 0.6 + p.x), 0.0, sin(uTime * 0.8 + p.x * 0.5));
    }`;
  const body = new Mesh(
    geometry.body,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-chomper-growth',
        vertexColors: true,
        uniforms: { ...uniforms, uSway: sway, uCore: { value: new Color('#8ff0cf') } },
        vertexShader: /* glsl */ `
          uniform float uTime; ${swayGlsl}
          uniform float uLight[${LIGHT_SLOTS}];
          attribute vec2 aMark; attribute vec2 aLight;
          varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec2 vMark; varying float vGlow;
          void main() {
            vec4 world = modelMatrix * vec4(swayed(position), 1.0);
            vWorld = world.xyz; vNormalW = normalize(mat3(modelMatrix) * normal); vColour = color; vMark = aMark;
            vGlow = aLight.x < 0.0 ? 0.0 : uLight[int(aLight.x + 0.5)] * smoothstep(0.15, 1.0, aAlong);
            gl_Position = projectionMatrix * viewMatrix * world;
          }`,
        // Multisampling reads the normal outside the triangle, where it can shrink to nothing.
        fragmentShader: /* glsl */ `
          ${lightingGlsl}
          uniform sampler2D uDetail; uniform vec3 uCore;
          varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec2 vMark; varying float vGlow;
          void main() {
            vec3 marks = texture2D(uDetail, vMark * 0.8).rgb;
            vec3 albedo = vColour * (1.04 - marks.x * 0.34);
            vec3 lit = pencilLight(albedo, vNormalW / max(length(vNormalW), 0.000001), normalize(cameraPosition - vWorld), marks);
            lit += uCore * vGlow * (0.42 + 0.16 * uPulse) * (1.0 - marks.x * 0.5);
            gl_FragColor = vec4(lit, 1.0);
          }`
      })
    )
  );
  const ink = new Mesh(geometry.hull, disposer.add(createInkHullMaterial(uniforms, { thickness: 0.022, colour: '#060d16' })));
  body.frustumCulled = ink.frustumCulled = false;
  return { body, ink, lights, sway };
};

const along = (values: readonly number[], t: number) => {
  const f = t * (values.length - 1);
  const i = Math.min(values.length - 2, Math.floor(f));
  return values[i] + (values[i + 1] - values[i]) * (f - i);
};

/** Slow points of light over the water. */
const createFireflies = ({ uniforms, disposer }: Kit) => {
  const count = 70;
  const random = createRandom(404);
  const positions = new Float32Array(count * 3);
  const traits = new Float32Array(count * 2);
  for (let i = 0; i < count; i += 1) {
    const x = between(random, -6.5, 7.5);
    const z = between(random, -6, 5);
    const ground = Math.sqrt(PLANET_RADIUS ** 2 - x * x - z * z);
    positions.set([x, ground + between(random, 0.25, 4.2) * random() + 0.2, z], i * 3);
    traits.set([random() * 100, between(random, 0.05, 0.13)], i * 2);
  }
  const geometry = disposer.add(new BufferGeometry());
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('aTraits', new BufferAttribute(traits, 2));
  const scale = { value: 1 };
  const calm = { value: 0 };
  const points = new Points(
    geometry,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-chomper-fireflies',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uTime: uniforms.uTime, uProgress: uniforms.uProgress, uScale: scale, uCalm: calm },
        // The camera cuts off whatever is nearer than 0.3: the floor is only for what is not drawn.
        vertexShader: /* glsl */ `
          uniform float uTime; uniform float uScale; uniform float uCalm; attribute vec2 aTraits; varying float vPower;
          void main() {
            float t = uTime * mix(1.0, 0.25, uCalm);
            vec3 p = position + 0.45 * vec3(sin(t * 0.31 + aTraits.x), 0.6 * sin(t * 0.43 + aTraits.x * 2.0), cos(t * 0.27 + aTraits.x * 1.7));
            vPower = 0.35 + 0.65 * smoothstep(-0.2, 1.0, sin(t * 0.9 + aTraits.x * 3.0));
            vec4 view = viewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * view;
            gl_PointSize = aTraits.y * uScale / max(-view.z, 0.01);
          }`,
        fragmentShader: /* glsl */ `
          uniform float uProgress; varying float vPower;
          void main() {
            float r = length(gl_PointCoord - 0.5) * 2.0;
            vec3 tone = mix(vec3(0.45, 0.95, 0.80), vec3(1.0, 0.78, 0.42), uProgress);
            gl_FragColor = vec4(tone * exp(-r * r * 5.0) * (1.0 - smoothstep(0.7, 1.0, r)) * vPower * 0.75, 1.0);
          }`
      })
    )
  );
  points.frustumCulled = false;
  points.renderOrder = 7;
  points.onBeforeRender = (renderer, _scene, camera) => {
    const target = renderer.getRenderTarget();
    scale.value = (target ? target.height : renderer.domElement.height) * camera.projectionMatrix.elements[5] * 0.5;
  };
  return { points, geometry, count, calm };
};

/** The cold glow behind Chomper that keeps his outline against the night. */
const createBacklight = ({ uniforms, disposer }: Kit) => {
  const mesh = new Mesh(
    disposer.add(new PlaneGeometry(2, 2)),
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-chomper-backlight',
        depthWrite: false,
        // In the opaque queue, right after the sky and before everything else.
        transparent: false,
        blending: AdditiveBlending,
        uniforms: { uSkyLow: uniforms.uSkyLow, uSkyGlow: uniforms.uSkyGlow, uProgress: uniforms.uProgress, uDetail: uniforms.uDetail },
        vertexShader: `varying vec2 vAt; void main() { vAt = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uSkyLow; uniform vec3 uSkyGlow; uniform float uProgress; uniform sampler2D uDetail; varying vec2 vAt;
          void main() {
            float r = length(vAt);
            float strokes = texture2D(uDetail, vAt * vec2(0.5, 0.9)).r;
            float power = exp(-r * r * 3.2) * (1.0 - smoothstep(0.6, 1.0, r)) * (1.0 - strokes * 0.35);
            gl_FragColor = vec4(mix(vec3(0.05, 0.17, 0.20), uSkyGlow * 0.5, uProgress) * power, 1.0);
          }`
      })
    )
  );
  mesh.renderOrder = -4;
  return mesh;
};

export interface Arena extends World {
  /**
   * The gathering at the end has its own shot: whoever stages it moves the camera
   * here, after the rig and before the sky and the figures are placed for it.
   */
  shoot: ((camera: PerspectiveCamera) => void) | null;
}

export const createArena = (kit: Kit): Arena => {
  const { uniforms, disposer } = kit;
  const node = new Group();
  const ground = new Group();
  const shore = createShore(kit);
  const growth = createGrowth(kit);
  const fireflies = createFireflies(kit);
  const backlight = createBacklight(kit);
  // The shared sky, without its moon: here the light will come from the horizon.
  const sky = createSky(uniforms, uniforms.uPatina.value, disposer);
  for (const part of sky.node.children) {
    const { material } = part as Mesh;
    if (material instanceof ShaderMaterial && material.name.startsWith('planet3d-moon')) part.visible = false;
  }
  ground.add(shore, growth.body, growth.ink);
  node.add(sky.node, backlight, ground, fireflies.points);

  const applyMood = createMoodBlender(uniforms, moods);
  const lights = new Float32Array(LIGHTS);
  const targets = new Float32Array(LIGHTS);
  const waveAges = new Float32Array(WAVE_SLOTS).fill(-1);
  const wavePowers = new Float32Array(WAVE_SLOTS);
  let nextWave = 0;
  let awake = 0;
  let travel = 0;
  let spin = 0;
  const share = () => {
    let sum = 0;
    for (let i = 0; i < LIGHTS; i += 1) {
      sum += lights[i];
      uniforms.uLight.value[i] = lights[i];
    }
    awake = sum / LIGHTS;
    uniforms.uProgress.value = awake;
  };

  return {
    shoot: null,
    node,
    ground,
    lights: growth.lights,
    heart: 0,
    moods,
    // Nothing runs past here, so nothing beside the path has to answer.
    answers: { sites: [], claim: () => null, wake() {}, wakeAll() {}, sleep() {} },
    get travel() {
      return travel;
    },
    set travel(value) {
      travel = value;
      ground.rotation.z = travel + spin;
    },
    get spin() {
      return spin;
    },
    set spin(value) {
      spin = value;
      ground.rotation.z = travel + spin;
    },
    get awake() {
      return awake;
    },
    setLight(index, value, immediate = false) {
      targets[index] = clamp01(value);
      if (!immediate) return;
      lights[index] = targets[index];
      share();
    },
    setProgress(progress, immediate = false) {
      for (let i = 0; i < LIGHTS; i += 1) this.setLight(i, clamp01(progress * LIGHTS - i), immediate);
    },
    emitWave(angle, lateral = 0, power = 1) {
      const { up } = trackPose(angle, 0, lateral);
      uniforms.uWave.value[nextWave].set(up[0], up[1], up[2], 0);
      waveAges[nextWave] = 0;
      wavePowers[nextWave] = power;
      nextWave = (nextWave + 1) % WAVE_SLOTS;
    },
    placeOnTrack(object, angle, height = 0, lateral = 0) {
      standOnTrack(object, angle, height, lateral);
    },
    update(seconds) {
      const ease = 1 - Math.exp(-seconds * 2.2);
      for (let i = 0; i < LIGHTS; i += 1) lights[i] += (targets[i] - lights[i]) * ease;
      share();
      for (let slot = 0; slot < WAVE_SLOTS; slot += 1) {
        if (waveAges[slot] < 0) continue;
        waveAges[slot] += seconds;
        const life = Math.max(0, 1 - waveAges[slot] / WAVE_SECONDS);
        uniforms.uWave.value[slot].w = waveAges[slot] * WAVE_SPEED;
        uniforms.uWavePower.value[slot] = wavePowers[slot] * life * life;
        if (life === 0) waveAges[slot] = -1;
      }
    },
    place({ time, calm, particles, rig }) {
      this.shoot?.(rig.camera);
      applyMood(awake);
      uniforms.uFillSky.value.multiplyScalar(1 + rig.opening * 0.35);
      uniforms.uFillGround.value.multiplyScalar(1 + rig.opening * 0.35);
      sky.update(time, rig.camera, calm, 0);
      growth.sway.value = calm ? 0.02 : 0.11;
      fireflies.calm.value = calm ? 1 : 0;
      fireflies.geometry.setDrawRange(0, Math.round(fireflies.count * particles));
      // Always behind him as seen from here, and always facing us.
      const { position, quaternion } = rig.camera;
      backlight.position.set(4.1, PLANET_RADIUS + 2.4, -1.6);
      backlight.position.sub(position).multiplyScalar(1.25).add(position);
      backlight.quaternion.copy(quaternion);
      backlight.scale.setScalar(mix(6.4, 9, smoothstep(0, 1, rig.away)));
    },
    setDetail(level) {
      growth.ink.visible = level < 2;
      fireflies.points.visible = level < 2;
    }
  };
};
