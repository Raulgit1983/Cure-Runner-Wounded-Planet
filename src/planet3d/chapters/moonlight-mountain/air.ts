import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial } from 'three';
import type { Kit } from '../../contracts';
import { PLANET_RADIUS } from '../../content/worldConfig';
import { createRandom } from '../../core/random';
import type { MountainUniforms } from './mirror';

const GLINTS = 56;

/** Ice dust in the moonlight: slow four-pointed glints that turn on and off. */
export const createGlints = ({ uniforms, disposer }: Kit, own: MountainUniforms) => {
  const random = createRandom(5150);
  const seeds = new Float32Array(GLINTS * 4);
  for (let i = 0; i < seeds.length; i += 1) seeds[i] = random();
  const geometry = disposer.add(new BufferGeometry());
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(GLINTS * 3), 3));
  geometry.setAttribute('aSeed', new BufferAttribute(seeds, 4));
  const local = { uDrift: { value: 0 }, uPointScale: { value: 1 }, uCalm: { value: 0 }, uJoy: { value: 0 } };
  const node = new Points(
    geometry,
    disposer.add(
      new ShaderMaterial({
        name: 'mountain-glints',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uTime: uniforms.uTime, uCore: own.uCore, uMoonlight: own.uMoonlight, uMoonBeat: own.uMoonBeat, ...local },
        // The point size divides by a depth that is never zero: a glint nearer than 2.5 has no light anyway.
        vertexShader: /* glsl */ `
          uniform float uTime; uniform float uDrift; uniform float uPointScale; uniform float uCalm;
          attribute vec4 aSeed; varying float vPower; varying float vTone;
          void main() {
            // Air over the track, scrolling with the ground and falling very slowly.
            float x = mod(aSeed.x * 32.0 - uDrift * (0.6 + aSeed.w * 0.4), 32.0) - 9.0;
            float fall = (1.0 - uCalm) * uTime * (0.10 + aSeed.w * 0.12);
            float y = ${PLANET_RADIUS.toFixed(1)} - 1.0 + mod(aSeed.z * 8.0 - fall, 8.0);
            float z = mix(2.8, -14.0, aSeed.y);
            vec3 p = vec3(x + sin(uTime * 0.4 + aSeed.w * 40.0) * 0.3 * (1.0 - uCalm), y, z);
            vec4 view = viewMatrix * vec4(p, 1.0);
            float wave = 0.5 + 0.5 * sin(uTime * (0.7 + aSeed.w) * (1.0 - uCalm) + aSeed.y * 50.0);
            float turn = wave * wave * wave;
            vPower = turn * smoothstep(-9.0, -6.0, x) * (1.0 - smoothstep(17.0, 23.0, x)) * smoothstep(2.5, 5.0, -view.z);
            vTone = aSeed.w;
            gl_Position = projectionMatrix * view;
            gl_PointSize = min((0.16 + aSeed.w * 0.20) * uPointScale / max(-view.z, 1.0), 48.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uCore; uniform vec3 uMoonlight; uniform float uMoonBeat; uniform float uJoy;
          varying float vPower; varying float vTone;
          void main() {
            vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
            float star = (1.0 - smoothstep(0.0, 0.16, p.x * p.y * 3.4 + (p.x + p.y) * 0.12 - 0.01)) * (1.0 - smoothstep(0.3, 1.0, max(p.x, p.y)));
            float halo = exp(-dot(p, p) * 7.0) * 0.25;
            vec3 tone = mix(uMoonlight, uCore, step(0.55, vTone));
            gl_FragColor = vec4(tone * (star + halo) * vPower * (0.45 + 0.35 * uMoonBeat + 0.45 * uJoy), 1.0);
          }`
      })
    )
  );
  node.frustumCulled = false;
  node.renderOrder = 4;
  node.onBeforeRender = (renderer, _scene, camera) => {
    const target = renderer.getRenderTarget();
    const height = target ? target.height : renderer.domElement.height;
    local.uPointScale.value = height * camera.projectionMatrix.elements[5] * 0.5;
  };
  return {
    node,
    /** `joy` 0..1 grows with the notes caught in a row. */
    update(travel: number, share: number, joy: number, calm: boolean) {
      geometry.setDrawRange(0, Math.round(GLINTS * share));
      local.uDrift.value = travel * PLANET_RADIUS;
      local.uCalm.value = calm ? 1 : 0;
      local.uJoy.value = joy;
    }
  };
};
