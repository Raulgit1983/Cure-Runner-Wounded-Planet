import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  Points,
  Quaternion,
  ShaderMaterial,
  Vector3
} from 'three';
import { PLANET_RADIUS } from '../content/worldConfig';
import { between, createRandom, smoothstep } from '../core/random';
import type { Disposer } from '../render/disposer';
import { GeometryBuilder } from '../render/GeometryBuilder';
import { createInkHullMaterial, createToonMaterial } from '../render/inkMaterials';
import type { WorldUniforms } from '../render/worldUniforms';
import { MOON_DIRECTION } from './sky';

/**
 * Teal shards from Moonlight Mountain, in three depths of air. They slide past
 * at a small share of the ground's speed: the sky moves, and it is far away.
 * Only the opening shows them. Beside the path they looked like something to
 * catch, and they passed over Tiburoncin and the staff.
 */
interface ShardBand {
  depth: number;
  /** Share of the ground's speed. */
  rate: number;
  size: readonly [number, number];
  count: number;
  /** Heights over the running camera, as a slope of the line of sight. */
  slope: readonly [number, number];
}
const BANDS: readonly ShardBand[] = [
  { depth: 64, rate: 0.05, size: [2.4, 3.6], count: 9, slope: [-0.08, 0.17] },
  { depth: 48, rate: 0.12, size: [1.2, 2.1], count: 8, slope: [-0.1, 0.16] },
  { depth: 36, rate: 0.25, size: [0.55, 1.0], count: 8, slope: [-0.09, 0.15] }
];
/** The running camera and its horizontal axes; see `camera/cameraRig.ts`. */
const EYE = new Vector3(-7, PLANET_RADIUS + 3.4, 6.4);
const AHEAD = new Vector3(0.807, 0, -0.59);
const RIGHT = new Vector3(0.59, 0, 0.807);
/** Where the moon is in that view, as slopes, and the air kept around it. */
const MOON = { across: MOON_DIRECTION.dot(RIGHT) / MOON_DIRECTION.dot(AHEAD), up: MOON_DIRECTION.y, clear: 0.205 };
/** Half the width of a band as a slope: past the edge of a wide screen. */
const REACH = 0.95;

const createShardGeometry = (seed: number) => {
  const random = createRandom(seed);
  const builder = new GeometryBuilder();
  const tones = ['#8fc7c4', '#a5d6bd', '#9db8d6', '#7fb0b4', '#b9e0cf'].map((hex) => new Color(hex));
  const axis = new Vector3(0, 1, 0);
  const side = new Vector3(1, 0, 0);
  const other = new Vector3(0, 0, 1);
  const sides = 5;
  const wide = between(random, 0.2, 0.28);
  const rings = [-0.32, 0.34].map((height, ring) =>
    Array.from({ length: sides }, (_, i) => {
      const theta = (i / sides) * Math.PI * 2 + ring * 0.12;
      const reach = wide * between(random, 0.8, 1.15) * (ring ? 1 : 0.78);
      return new Vector3()
        .addScaledVector(axis, height * between(random, 0.85, 1.1))
        .addScaledVector(side, Math.cos(theta) * reach)
        .addScaledVector(other, Math.sin(theta) * reach);
    })
  );
  const top = axis.clone();
  const bottom = axis.clone().multiplyScalar(-0.75);
  const face = (a: Vector3, b: Vector3, c: Vector3) => {
    const normal = new Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
    const flip = normal.dot(a.clone().add(b).add(c)) < 0;
    if (flip) normal.negate();
    const colour = tones[Math.floor(random() * tones.length)];
    const ids = (flip ? [a, c, b] : [a, b, c]).map((point) =>
      builder.vertex({
        position: point,
        normal,
        hull: point.clone().normalize(),
        colour,
        mark: [point.dot(side) * 2.4, point.dot(axis) * 2.4]
      })
    );
    builder.triangle(ids[0], ids[1], ids[2]);
  };
  for (let i = 0; i < sides; i += 1) {
    const j = (i + 1) % sides;
    face(rings[0][i], rings[0][j], rings[1][j]);
    face(rings[0][i], rings[1][j], rings[1][i]);
    face(rings[1][i], rings[1][j], top);
    face(rings[0][i], rings[0][j], bottom);
  }
  return builder.build();
};

const createShards = (uniforms: WorldUniforms, disposer: Disposer) => {
  const random = createRandom(554);
  const node = new Group();
  const body = disposer.add(createToonMaterial(uniforms, { glow: 'crystal', markScale: 0.3 }));
  const ink = disposer.add(createInkHullMaterial(uniforms, { thickness: 0.02 }));
  const shards = BANDS.flatMap((band) =>
    Array.from({ length: band.count }, (_, i) => ({
      band,
      across: ((i + between(random, 0.1, 0.9)) / band.count) * 2 * REACH - REACH,
      up: between(random, band.slope[0], band.slope[1]),
      size: between(random, band.size[0], band.size[1]),
      lean: between(random, -0.75, 0.75),
      spin: between(random, 0.12, 0.3) * (random() < 0.5 ? -1 : 1),
      phase: random() * 6.28
    }))
  );
  const kinds = [554, 91].map((seed, kind) => {
    const members = shards.filter((_, index) => index % 2 === kind);
    const geometry = disposer.add(createShardGeometry(seed));
    const mesh = new InstancedMesh(geometry, body, members.length);
    const line = new InstancedMesh(geometry, ink, members.length);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    line.instanceMatrix = mesh.instanceMatrix;
    for (const part of [mesh, line]) {
      part.frustumCulled = false;
      disposer.add(part);
      node.add(part);
    }
    return { mesh, members };
  });
  const matrix = new Matrix4();
  const place = new Vector3();
  const scale = new Vector3();
  const turn = new Quaternion();
  const euler = new Euler();
  return {
    node,
    update(time: number, distance: number, calm: boolean, opening: number) {
      const shown = smoothstep(0.05, 0.45, opening);
      node.visible = shown > 0;
      if (!node.visible) return;
      for (const { mesh, members } of kinds) {
        for (let slot = 0; slot < members.length; slot += 1) {
          const shard = members[slot];
          const { band } = shard;
          const span = REACH * 2;
          const moved = shard.across - (distance * band.rate * (calm ? 0.5 : 1)) / band.depth;
          const across = moved - Math.floor((moved + REACH) / span) * span;
          // Drifts over the moon in an arc instead of crossing its face.
          const beside = across - MOON.across;
          const needed = beside * beside < MOON.clear * MOON.clear ? MOON.up + Math.sqrt(MOON.clear * MOON.clear - beside * beside) : -1;
          const up = Math.max(shard.up, needed) + (calm ? 0 : Math.sin(time * 0.35 + shard.phase) * 0.006);
          place
            .copy(EYE)
            .addScaledVector(AHEAD, band.depth)
            .addScaledVector(RIGHT, across * band.depth);
          place.y += up * band.depth;
          euler.set(0, calm ? shard.phase : shard.phase + time * shard.spin, shard.lean, 'ZYX');
          // Never exactly 0: the shaders ask where its faces point.
          const grown = Math.max(0.0001, shard.size * shown * smoothstep(REACH, REACH * 0.9, Math.abs(across)));
          matrix.compose(place, turn.setFromEuler(euler), scale.setScalar(grown));
          mesh.setMatrixAt(slot, matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  };
};

export interface Drift {
  readonly node: Group;
  /** Share of the fireflies that is drawn, from the quality ladder. */
  setDensity(share: number): void;
  update(time: number, travel: number, reducedMotion: boolean, opening: number): void;
}

const FIREFLIES = 90;

/** Shards and fireflies: everything that floats around the planet. */
export const createDrift = (
  uniforms: WorldUniforms,
  disposer: Disposer
): Drift => {
  const node = new Group();
  const shards = createShards(uniforms, disposer);

  const random = createRandom(4242);
  const seeds = new Float32Array(FIREFLIES * 4);
  for (let i = 0; i < seeds.length; i += 1) seeds[i] = random();
  const geometry = disposer.add(new BufferGeometry());
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(FIREFLIES * 3), 3));
  geometry.setAttribute('aSeed', new BufferAttribute(seeds, 4));
  const local = {
    uDrift: { value: 0 },
    uPointScale: { value: 1 },
    uCalm: { value: 0 }
  };
  const fireflies = new Points(
    geometry,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-fireflies',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uTime: uniforms.uTime, uProgress: uniforms.uProgress, ...local },
        // The floor under the depth is nearer than anything the camera draws.
        vertexShader: /* glsl */ `
          uniform float uTime; uniform float uDrift; uniform float uPointScale; uniform float uCalm;
          attribute vec4 aSeed;
          varying float vPower; varying float vTone;
          void main() {
            // A band of air over the track, scrolling with the ground.
            float x = mod(aSeed.x * 34.0 - uDrift * (0.7 + aSeed.w * 0.5), 34.0) - 10.0;
            float z = mix(3.6, -15.0, aSeed.y);
            float y = ${PLANET_RADIUS.toFixed(1)} + mix(-1.6, 6.6, aSeed.z);
            float wander = 1.0 - uCalm;
            vec3 p = vec3(x, y, z) + wander * vec3(
              sin(uTime * 0.7 + aSeed.w * 40.0) * 0.4,
              sin(uTime * 0.9 + aSeed.x * 30.0) * 0.5,
              cos(uTime * 0.6 + aSeed.z * 20.0) * 0.5);
            vec4 view = viewMatrix * vec4(p, 1.0);
            float blink = 0.55 + 0.45 * sin(uTime * (1.0 + aSeed.w * 1.4) + aSeed.y * 50.0) * wander;
            float edge = smoothstep(-10.0, -6.0, x) * (1.0 - smoothstep(18.0, 24.0, x));
            vPower = blink * edge * smoothstep(2.5, 5.0, -view.z);
            vTone = aSeed.w;
            gl_Position = projectionMatrix * view;
            gl_PointSize = min((0.20 + aSeed.w * 0.30) * uPointScale / max(-view.z, 0.1), 64.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uProgress;
          varying float vPower; varying float vTone;
          void main() {
            float r = length(gl_PointCoord - 0.5) * 2.0;
            float heart = 1.0 - smoothstep(0.08, 0.26, r);
            float halo = exp(-r * r * 6.0) * (1.0 - smoothstep(0.6, 1.0, r));
            vec3 gold = vec3(1.0, 0.74, 0.32);
            vec3 green = vec3(0.62, 1.0, 0.55);
            // Green, as the sparks that leave the planet in his drawing; some are gold.
            vec3 tone = mix(gold, green, step(0.50 - uProgress * 0.2, vTone));
            gl_FragColor = vec4((tone * halo * 0.42 + mix(tone, vec3(1.0), 0.5) * heart * 1.25) * vPower, 1.0);
          }
        `
      })
    )
  );
  fireflies.frustumCulled = false;
  fireflies.renderOrder = 4;
  fireflies.onBeforeRender = (renderer, _scene, camera) => {
    const target = renderer.getRenderTarget();
    const height = target ? target.height : renderer.domElement.height;
    local.uPointScale.value = height * camera.projectionMatrix.elements[5] * 0.5;
  };

  node.add(shards.node, fireflies);

  return {
    node,
    setDensity(share) {
      geometry.setDrawRange(0, Math.round(FIREFLIES * share));
    },
    update(time, travel, reducedMotion, opening) {
      local.uDrift.value = travel * PLANET_RADIUS;
      local.uCalm.value = reducedMotion ? 1 : 0;
      shards.update(time, travel * PLANET_RADIUS, reducedMotion, opening);
    }
  };
};
