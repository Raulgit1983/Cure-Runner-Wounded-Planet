import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  Points,
  ShaderMaterial,
  Vector3
} from 'three';
import { PLANET_RADIUS } from '../content/worldConfig';
import { between, createRandom } from '../core/random';
import type { Disposer } from '../render/disposer';
import { GeometryBuilder } from '../render/GeometryBuilder';
import { createInkHullMaterial, createToonMaterial } from '../render/inkMaterials';
import type { WorldUniforms } from '../render/worldUniforms';

/**
 * Teal shards from Moonlight Mountain, floating far behind the track.
 * [x, y, z, size, lean] in world units; they do not turn with the planet.
 */
const SHARDS: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [34, 15, -30, 3.6, 0.35],
  [38, 12.5, -31, 2.3, -0.5],
  [31, 11, -33, 1.7, 0.9],
  [22, 17.5, -40, 2.5, -0.3],
  [19, 15, -41, 1.5, 0.6],
  [54, 17, -26, 3.2, -0.2],
  [57, 12, -28, 2, 0.6],
  [6, 20, -46, 2.2, 0.4],
  [48, 3, -44, 3.6, -0.6],
  [-14, 14, -44, 2.8, 0.25],
  [-17, 9, -42, 1.8, -0.55],
  [44, -10, -34, 2.6, 0.4],
  [30, -16, 26, 3, -0.4],
  [-30, -12, -34, 2.6, 0.5]
];

const createShardGeometry = () => {
  const random = createRandom(554);
  const builder = new GeometryBuilder();
  const tones = ['#8fc7c4', '#a5d6bd', '#9db8d6', '#7fb0b4', '#b9e0cf'].map((hex) => new Color(hex));
  for (const [x, y, z, size, lean] of SHARDS) {
    const centre = new Vector3(x, y, z);
    const axis = new Vector3(Math.sin(lean), Math.cos(lean), between(random, -0.3, 0.3)).normalize();
    const side = new Vector3(0.3, 0.1, 1).cross(axis).normalize();
    const other = new Vector3().crossVectors(axis, side);
    const sides = 5;
    const wide = size * between(random, 0.2, 0.28);
    const rings: Vector3[][] = [-0.32, 0.34].map((height, ring) =>
      Array.from({ length: sides }, (_, i) => {
        const theta = (i / sides) * Math.PI * 2 + ring * 0.12;
        const reach = wide * between(random, 0.8, 1.15) * (ring ? 1 : 0.78);
        return centre
          .clone()
          .addScaledVector(axis, height * size * between(random, 0.85, 1.1))
          .addScaledVector(side, Math.cos(theta) * reach)
          .addScaledVector(other, Math.sin(theta) * reach);
      })
    );
    const top = centre.clone().addScaledVector(axis, size);
    const bottom = centre.clone().addScaledVector(axis, -size * 0.75);
    const phase = random() * 6.28;
    const face = (a: Vector3, b: Vector3, c: Vector3) => {
      const normal = new Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
      const outward = a.clone().add(b).add(c).divideScalar(3).sub(centre);
      const flip = normal.dot(outward) < 0;
      if (flip) normal.negate();
      const colour = tones[Math.floor(random() * tones.length)];
      const ids = (flip ? [a, c, b] : [a, b, c]).map((point) =>
        builder.vertex({
          position: point,
          normal,
          hull: point.clone().sub(centre).normalize(),
          colour,
          mark: [point.dot(side) * 0.8, point.dot(axis) * 0.8],
          along: phase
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
  }
  return builder.build();
};

export interface Drift {
  readonly node: Group;
  /** Share of the fireflies that is drawn, from the quality ladder. */
  setDensity(share: number): void;
  update(time: number, travel: number, reducedMotion: boolean): void;
}

const FIREFLIES = 90;

/** Shards and fireflies: everything that floats around the planet. */
export const createDrift = (
  uniforms: WorldUniforms,
  lightCount: number,
  disposer: Disposer
): Drift => {
  const node = new Group();
  const shardGeometry = disposer.add(createShardGeometry());
  const shards = new Group();
  shards.add(
    new Mesh(shardGeometry, disposer.add(createToonMaterial(uniforms, lightCount, { glow: 'crystal', markScale: 0.3 }))),
    new Mesh(shardGeometry, disposer.add(createInkHullMaterial(uniforms, { thickness: 0.03 })))
  );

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
            float edge = smoothstep(-10.0, -6.0, x) * smoothstep(24.0, 18.0, x);
            vPower = blink * edge * smoothstep(2.5, 5.0, -view.z);
            vTone = aSeed.w;
            gl_Position = projectionMatrix * view;
            gl_PointSize = min((0.20 + aSeed.w * 0.30) * uPointScale / -view.z, 64.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uProgress;
          varying float vPower; varying float vTone;
          void main() {
            float r = length(gl_PointCoord - 0.5) * 2.0;
            float heart = smoothstep(0.26, 0.08, r);
            float halo = exp(-r * r * 6.0) * smoothstep(1.0, 0.6, r);
            vec3 gold = vec3(1.0, 0.74, 0.32);
            vec3 green = vec3(0.62, 1.0, 0.55);
            vec3 tone = mix(gold, green, step(0.72 - uProgress * 0.2, vTone));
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

  node.add(shards, fireflies);
  for (const child of shards.children) child.frustumCulled = false;

  return {
    node,
    setDensity(share) {
      geometry.setDrawRange(0, Math.round(FIREFLIES * share));
    },
    update(time, travel, reducedMotion) {
      local.uDrift.value = travel * PLANET_RADIUS;
      local.uCalm.value = reducedMotion ? 1 : 0;
      shards.position.y = reducedMotion ? 0 : Math.sin(time * 0.35) * 0.5;
      shards.rotation.y = reducedMotion ? 0 : Math.sin(time * 0.06) * 0.02;
    }
  };
};
