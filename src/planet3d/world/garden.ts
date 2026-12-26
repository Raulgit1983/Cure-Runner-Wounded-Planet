import {
  BackSide,
  Color,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  type PerspectiveCamera,
  Quaternion,
  ShaderMaterial,
  Sphere,
  Vector3
} from 'three';
import { createSight } from '../camera/sight';
import { PLANET_RADIUS, type PlanetPalette } from '../content/worldConfig';
import { between, createRandom } from '../core/random';
import type { Disposer } from '../render/disposer';
import { GeometryBuilder } from '../render/GeometryBuilder';
import { LOW_AHEAD, standsInView } from '../render/arcWindow';
import { lightingGlsl } from '../render/inkMaterials';
import type { WorldUniforms } from '../render/worldUniforms';
import { createGardenPlan, pickSite, type GardenSite } from './gardenPlan';
import type { PlanetLayout } from './planetLayout';

/**
 * The curled ferns with drops of light that grow at the foot of the cover,
 * asleep along the path. Round and soft: nothing here looks like a thorn.
 */
export interface Garden {
  readonly node: Group;
  readonly sites: readonly GardenSite[];
  /** Chooses the plant that answers a note; it is taken from now on. */
  claim(travel: number): number | null;
  /** It opens, or nods with light if it was open already. */
  wake(index: number): void;
  wakeAll(): void;
  sleep(): void;
  update(seconds: number): void;
  /** Draws only the plants the running camera can see, or, from far away, all that this one can. */
  showArc(travel: number, whole: boolean, camera: PerspectiveCamera): void;
  setDetail(level: 0 | 1 | 2): void;
}

interface TubeOptions {
  points: Vector3[];
  radius: (t: number) => number;
  /** Depth of the section compared with its width: thin for a leaf. */
  flat?: number;
  sides?: number;
  colour: (t: number) => Color;
  /** 1 for what holds light. */
  glow?: number;
  height: number;
}

const addTube = (builder: GeometryBuilder, options: TubeOptions) => {
  const { points, radius, flat = 1, sides = 6, colour, glow = 0, height } = options;
  const first = builder.count;
  const depth = new Vector3(0, 0, 1);
  points.forEach((point, ring) => {
    const t = ring / (points.length - 1);
    const axis = points[Math.min(points.length - 1, ring + 1)]
      .clone()
      .sub(points[Math.max(0, ring - 1)])
      .normalize();
    const side = new Vector3().crossVectors(depth, axis).normalize();
    const reach = radius(t);
    for (let i = 0; i <= sides; i += 1) {
      const theta = (i / sides) * Math.PI * 2;
      const across = Math.cos(theta);
      const deep = Math.sin(theta);
      builder.vertex({
        position: point
          .clone()
          .addScaledVector(side, across * reach)
          .addScaledVector(depth, deep * reach * flat),
        normal: side.clone().multiplyScalar(across * flat).addScaledVector(depth, deep).normalize(),
        hull: side.clone().multiplyScalar(across).addScaledVector(depth, deep).normalize(),
        colour: colour(t),
        mark: [i / sides, t * 1.5],
        light: [glow, 0],
        along: Math.min(1, Math.max(0, point.y / height))
      });
    }
  });
  builder.grid(first, points.length, sides + 1, true);
};

const STEM = new Color('#7d8f55');
const LEAF = new Color('#8fb57c');
const LEAF_TIP = new Color('#c4dfa2');
const BUD = new Color('#ecffc8');

const leaf = (from: Vector3, angle: number, length: number, bend: number) =>
  Array.from({ length: 7 }, (_, i) => {
    const t = i / 6;
    const lean = angle + bend * t;
    return from
      .clone()
      .add(new Vector3(Math.sin(lean) * length * t, Math.cos(lean) * length * t, Math.sin(angle * 3) * 0.12 * t));
  });

const drop = (centre: Vector3, size: number) =>
  Array.from({ length: 7 }, (_, i) => centre.clone().add(new Vector3(0, (i / 6 - 0.5) * size * 2, 0)));
const dropRadius = (size: number) => (t: number) => Math.sin(Math.PI * Math.min(1, t * 0.97 + 0.015)) ** 0.7 * size * 0.92 + 0.002;

const leafStyle = {
  radius: (t: number) => 0.012 + 0.1 * Math.sin(Math.PI * t ** 0.8) ** 0.9,
  flat: 0.3,
  colour: (t: number) => LEAF.clone().lerp(LEAF_TIP, t)
};

const createFern = () => {
  const builder = new GeometryBuilder();
  // Straight up, then the curl of a treble clef's tail.
  const stem = Array.from({ length: 17 }, (_, i) => {
    const t = i / 16;
    if (t < 0.5) return new Vector3(Math.sin(t * 3) * 0.05 - 0.05, t * 1.3, 0);
    const turn = ((t - 0.5) / 0.5) * Math.PI * 1.75;
    const curl = 0.23 * (1 - ((t - 0.5) / 0.5) * 0.55);
    return new Vector3(0.18 - Math.cos(turn) * curl, 0.65 + Math.sin(turn) * curl * 1.05, 0);
  });
  addTube(builder, {
    points: stem,
    radius: (t) => 0.052 * (1 - t * 0.55),
    colour: (t) => STEM.clone().lerp(LEAF_TIP, t * 0.8),
    sides: 5,
    height: 0.9
  });
  const end = stem[stem.length - 1];
  addTube(builder, { points: drop(end, 0.115), radius: dropRadius(0.115), colour: () => BUD, glow: 1, sides: 7, height: 0.9 });
  addTube(builder, { points: leaf(new Vector3(-0.03, 0.12, 0.02), -0.8, 0.46, -0.6), ...leafStyle, height: 0.9 });
  addTube(builder, { points: leaf(new Vector3(0, 0.05, 0.03), 0.95, 0.4, 0.5), ...leafStyle, height: 0.9 });
  return builder.build();
};

const createBloom = () => {
  const builder = new GeometryBuilder();
  for (const [angle, length, bend] of [[-1.15, 0.5, -0.35], [-0.5, 0.58, -0.35], [0.45, 0.6, 0.35], [1.1, 0.48, 0.4]] as const) {
    addTube(builder, { points: leaf(new Vector3(angle * 0.05, -0.03, 0), angle, length, bend), ...leafStyle, height: 0.75 });
  }
  const stem = Array.from({ length: 6 }, (_, i) => new Vector3(Math.sin(i * 0.5) * 0.03, i * 0.11, 0.05));
  addTube(builder, { points: stem, radius: () => 0.03, colour: () => STEM, sides: 5, height: 0.75 });
  addTube(builder, {
    points: drop(new Vector3(0.02, 0.64, 0.05), 0.14),
    radius: dropRadius(0.14),
    sides: 7,
    colour: () => BUD,
    glow: 1,
    height: 0.75
  });
  return builder.build();
};

const growGlsl = /* glsl */ `
  attribute float aAlong; attribute vec3 aGrow;
  // aGrow: x = how open (it may overshoot a little), y = nod, z = its own phase.
  vec3 grown(vec3 p, float time) {
    float open = aGrow.x;
    float fold = (1.0 - open) * 1.25 * aAlong + sin(time * 1.3 + aGrow.z) * 0.07 * aAlong + sin(aGrow.y * 9.0) * aGrow.y * 0.22 * aAlong;
    float c = cos(fold); float s = sin(fold);
    p.xy = mat2(c, -s, s, c) * p.xy;
    return p * mix(0.42, 1.0, open) * (1.0 + 0.10 * aGrow.y);
  }
`;

/** Between the plates the core of the planet lies this much deeper. */
const SINKS = 0.4;
/** Farther than this from the centre, the camera sees no lines on the plants. */
const INKED_WITHIN = PLANET_RADIUS * 2.3;

export const createGarden = (
  layout: PlanetLayout,
  uniforms: WorldUniforms,
  disposer: Disposer,
  palette: PlanetPalette
): Garden => {
  const sites = createGardenPlan(layout);
  const node = new Group();
  const body = disposer.add(
    new ShaderMaterial({
      name: 'planet3d-garden',
      vertexColors: true,
      uniforms: { ...uniforms, uCore: { value: new Color(palette.core) } },
      vertexShader: /* glsl */ `
        uniform float uTime;
        ${growGlsl}
        attribute vec2 aLight; attribute vec2 aMark;
        varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec2 vMark; varying float vBud; varying vec2 vOpen;
        void main() {
          mat4 place_ = modelMatrix * instanceMatrix;
          vec4 world = place_ * vec4(grown(position, uTime), 1.0);
          vWorld = world.xyz; vColour = color; vMark = aMark; vBud = aLight.x; vOpen = aGrow.xy;
          vNormalW = normalize(mat3(place_) * normal);
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      // Multisampling reads the normal outside the triangle, where it may have no length.
      fragmentShader: /* glsl */ `
        ${lightingGlsl}
        uniform sampler2D uDetail; uniform vec3 uCore;
        varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec2 vMark; varying float vBud; varying vec2 vOpen;
        void main() {
          vec3 n = vNormalW / max(length(vNormalW), 0.000001);
          vec3 view = normalize(cameraPosition - vWorld);
          vec3 marks = texture2D(uDetail, vMark * 0.5).rgb;
          float open = clamp(vOpen.x, 0.0, 1.0);
          vec3 albedo = mix(vec3(0.27, 0.33, 0.27), vColour, open) * (1.0 - marks.x * 0.30);
          vec3 colour = pencilLight(albedo, n, view, marks) + albedo * open * (0.16 + 0.5 * vOpen.y);
          // The same light as the buds on the roots, breathing on the beat.
          float front = clamp(dot(n, view), 0.0, 1.0);
          vec3 light = mix(vec3(0.52, 0.86, 0.34), vec3(1.30, 1.30, 0.66), smoothstep(0.25, 0.95, front));
          light *= 0.86 + 0.24 * uPulse + 0.7 * vOpen.y;
          colour = mix(colour, light, vBud * smoothstep(0.3, 0.9, open));
          gl_FragColor = vec4(colour, 1.0);
        }`
    })
  );
  const ink = disposer.add(
    new ShaderMaterial({
      name: 'planet3d-garden-ink',
      side: BackSide,
      uniforms: { uTime: uniforms.uTime, uInk: { value: new Color(palette.ink) } },
      vertexShader: /* glsl */ `
        uniform float uTime;
        ${growGlsl}
        attribute vec3 aHull;
        void main() {
          mat4 place_ = modelMatrix * instanceMatrix;
          vec4 world = place_ * vec4(grown(position, uTime), 1.0);
          float away = distance(cameraPosition, world.xyz);
          world.xyz += normalize(mat3(place_) * aHull) * (0.011 + away * 0.0010) * mix(0.45, 1.0, clamp(aGrow.x, 0.0, 1.0));
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: `uniform vec3 uInk; void main() { gl_FragColor = vec4(uInk, 1.0); }`
    })
  );

  const random = createRandom(77);
  const grow = new Float32Array(sites.length);
  const push = new Float32Array(sites.length);
  const nod = new Float32Array(sites.length);
  const target = new Uint8Array(sites.length);
  const claimed = new Uint8Array(sites.length);
  const phase = new Float32Array(sites.length);
  let inked = true;
  const sight = createSight(SINKS);
  const turned = new Matrix4();
  const sets = [createFern, createBloom].map((create, kind) => {
    const members = sites.map((site, index) => ({ site, index })).filter(({ site }) => site.kind === kind);
    const geometry = disposer.add(create());
    const state = new InstancedBufferAttribute(new Float32Array(members.length * 3), 3).setUsage(DynamicDrawUsage);
    geometry.setAttribute('aGrow', state);
    const mesh = new InstancedMesh(geometry, body, members.length);
    const line = new InstancedMesh(geometry, ink, members.length);
    line.instanceMatrix = mesh.instanceMatrix;
    const matrix = new Matrix4();
    const quaternion = new Quaternion();
    const places = members.map(({ site, index }) => {
      const up = new Vector3().fromArray(site.direction);
      const forward = new Vector3(Math.cos(site.angle), -Math.sin(site.angle), 0);
      const lateral = new Vector3(0, 0, 1).addScaledVector(up, -up.z).normalize();
      // Its flat side towards the running camera, a little different each time.
      const face = 0.94 + between(random, -0.35, 0.35);
      const x = forward.multiplyScalar(Math.cos(face)).addScaledVector(lateral, Math.sin(face)).multiplyScalar(site.turn);
      const z = new Vector3().crossVectors(x, up).normalize();
      x.crossVectors(up, z).normalize();
      quaternion.setFromRotationMatrix(matrix.makeBasis(x, up, z));
      matrix.compose(up.clone().multiplyScalar(PLANET_RADIUS - 0.02), quaternion, new Vector3().setScalar(site.size));
      phase[index] = random() * 6.28;
      // All of it, swaying and opening with a bounce, on the ground.
      const ball = new Sphere(up.multiplyScalar(PLANET_RADIUS + site.size * 0.45), site.size * 0.9);
      return { index, angle: site.angle, ball, matrix: matrix.clone() };
    });
    for (const part of [mesh, line]) {
      part.frustumCulled = false;
      disposer.add(part);
      node.add(part);
    }
    return { state, mesh, line, places };
  });

  return {
    node,
    sites,
    claim(travel) {
      const found = pickSite(sites, (index) => claimed[index] === 1, travel);
      if (!found) return null;
      claimed[found.index] = 1;
      return found.index;
    },
    wake(index) {
      if (target[index]) nod[index] = 1;
      else {
        target[index] = 1;
        nod[index] = 0.6;
      }
      claimed[index] = 1;
    },
    wakeAll() {
      target.fill(1);
      claimed.fill(1);
    },
    sleep() {
      target.fill(0);
      claimed.fill(0);
    },
    setDetail(level) {
      node.visible = level < 2;
      inked = level < 1;
    },
    update(seconds) {
      if (seconds <= 0) return;
      for (let i = 0; i < sites.length; i += 1) {
        // A light spring: it opens with a small bounce and settles.
        push[i] += ((target[i] - grow[i]) * 130 - push[i] * 13) * seconds;
        grow[i] = Math.max(0, grow[i] + push[i] * seconds);
        nod[i] *= Math.exp(-seconds * 3.2);
      }
    },
    showArc(travel, whole, camera) {
      if (whole) sight.aim(camera, turned.makeRotationZ(travel));
      // The plants in sight move to the front of the list; only those are drawn.
      for (const { state, mesh, line, places } of sets) {
        let slot = 0;
        for (const { index, angle, ball, matrix } of places) {
          if (whole ? !sight.sees(ball) : !standsInView(angle, travel, undefined, LOW_AHEAD)) continue;
          mesh.setMatrixAt(slot, matrix);
          state.setXYZ(slot, grow[index], nod[index], phase[index]);
          slot += 1;
        }
        mesh.count = line.count = slot;
        // From far away its lines would be thinner than a pixel; while the camera
        // comes down or leaves they must not come and go before his eyes.
        line.visible = inked && (!whole || camera.position.length() < INKED_WITHIN);
        mesh.instanceMatrix.needsUpdate = true;
        state.needsUpdate = true;
      }
    }
  };
};
