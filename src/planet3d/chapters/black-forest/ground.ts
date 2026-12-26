import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, FrontSide, ShaderMaterial } from 'three';
import { PLANET_RADIUS } from '../../content/worldConfig';
import { lightingGlsl, wavesGlsl } from '../../render/inkMaterials';
import type { WorldUniforms } from '../../render/worldUniforms';
import { EMBER, GLOW, type ForestUniforms } from './forestMaterial';

/** Half the width of the path, in units. It stays lighter than the forest. */
export const PATH_HALF = 1.3;

/** The earth: gentle hills away from the path, exactly round under the feet. */
export const heightAt = (angle: number, latitude: number) => {
  const away = Math.min(1, Math.max(0, (Math.abs(latitude) - 0.2) / 0.22));
  const hills =
    Math.sin(angle * 5 + latitude * 4) * 0.5 + Math.sin(angle * 9 - latitude * 7 + 1.3) * 0.3 + Math.cos(angle * 3 + latitude * 11) * 0.35;
  return away * hills * 0.065;
};

export const createGroundGeometry = () => {
  const columns = 108;
  const rows = 46;
  const positions = new Float32Array((columns + 1) * (rows + 1) * 3);
  let at = 0;
  for (let r = 0; r <= rows; r += 1) {
    // Rows are closer together near the path, where the eye is.
    const v = (r / rows) * 2 - 1;
    const latitude = (Math.sign(v) * Math.abs(v) ** 1.25 * Math.PI) / 2;
    for (let c = 0; c <= columns; c += 1) {
      const angle = (c / columns) * Math.PI * 2;
      const radius = PLANET_RADIUS + (c === columns ? heightAt(0, latitude) : heightAt(angle, latitude));
      positions[at++] = Math.sin(angle) * Math.cos(latitude) * radius;
      positions[at++] = Math.cos(angle) * Math.cos(latitude) * radius;
      positions[at++] = Math.sin(latitude) * radius;
    }
  }
  const indices: number[] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < columns; c += 1) {
      const a = r * (columns + 1) + c;
      const [b, d, e] = [a + 1, a + columns + 1, a + columns + 2];
      indices.push(a, d, b, b, d, e);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
};

// In the shader, from top to bottom:
// - Once round is a whole number of repeats, so there is no seam.
//   The tiny offset keeps `atan` off (0, 0) at the poles.
// - Close to the poles the strokes would bunch up: there they follow the side.
// - The two edges of the path are drawn, with a pencil that lifts now and then.
// - A pale pool at his feet, as in the 2D forest: he never sinks in the dark.
// - Warm breath of the great tree, and the rings of light of every note.
export const createGroundMaterial = (uniforms: WorldUniforms, forest: ForestUniforms) =>
  new ShaderMaterial({
    name: 'forest-ground',
    side: FrontSide,
    uniforms: {
      ...uniforms,
      ...forest,
      uGlowTone: { value: new Color(GLOW) },
      uEmber: { value: new Color(EMBER) },
      uEarth: { value: new Color('#1d3944') },
      uDeep: { value: new Color('#0f222d') },
      uMoss: { value: new Color('#28604f') },
      uPath: { value: new Color('#3a636a') },
      uPathAwake: { value: new Color('#57877f') }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld; varying vec3 vNormalW; varying vec3 vLocal;
      void main() {
        vLocal = position;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      ${lightingGlsl}
      ${wavesGlsl}
      uniform sampler2D uDetail; uniform sampler2D uPatina;
      uniform vec3 uGlowTone; uniform vec3 uEmber; uniform vec3 uEarth; uniform vec3 uDeep; uniform vec3 uMoss; uniform vec3 uPath; uniform vec3 uPathAwake;
      uniform vec4 uWarm; uniform vec3 uHero;
      varying vec3 vWorld; varying vec3 vNormalW; varying vec3 vLocal;
      void main() {
        vec3 n = normalize(vNormalW);
        vec3 view = normalize(cameraPosition - vWorld);
        vec3 up = normalize(vLocal);
        float lap = atan(up.x, up.y + 0.000001) / 6.2831853;
        float across = asin(clamp(up.z, -1.0, 1.0)) * ${PLANET_RADIUS.toFixed(1)};
        vec2 cloudAt = vec2(lap * 6.0, across * 0.10);
        vec3 cloud = texture2D(uPatina, cloudAt).rgb;
        vec3 small = uPlain < 0.5 ? texture2D(uPatina, vec2(lap * 19.0, across * 0.31)).rgb : cloud.brg;
        vec2 strokesAt = abs(up.z) < 0.8 ? vec2(lap * 26.0, across * 0.44) : vLocal.xy * 0.36;
        vec3 marks = textureGrad(uDetail, strokesAt, dFdx(vLocal.xy) * 0.4, dFdy(vLocal.xy) * 0.4).rgb;
        vec3 cross_ = uPlain < 0.5 ? textureGrad(uDetail, strokesAt.yx * vec2(1.7, 1.0) + 0.4, dFdx(vLocal.xy) * 0.6, dFdy(vLocal.xy) * 0.6).rgb : marks.yxz;

        vec3 earth = mix(uDeep, uEarth, smoothstep(0.18, 0.72, cloud.r + small.g * 0.3 - 0.1));
        earth = mix(earth, uMoss, smoothstep(0.50, 0.72, cloud.g * 0.7 + small.b * 0.4) * 0.72);
        float wobble = (small.r - 0.5) * 0.7 + (cloud.b - 0.5) * 0.5;
        float side = abs(across) + wobble;
        float path = 1.0 - smoothstep(${(PATH_HALF - 0.16).toFixed(2)}, ${(PATH_HALF + 0.24).toFixed(2)}, side);
        vec3 trodden = mix(uPath, uPathAwake, uProgress) * (0.88 + small.g * 0.24);
        vec3 albedo = mix(earth, trodden, path);
        float edge = (1.0 - smoothstep(0.02, 0.075, abs(side - ${(PATH_HALF + 0.02).toFixed(2)}))) * smoothstep(0.20, 0.50, small.b + marks.x * 0.3);
        albedo *= 1.12 - marks.x * 0.46;
        albedo += albedo * cross_.x * 0.30;
        vec3 lit = mix(pencilLight(albedo, n, view, marks), albedo, 0.10);
        lit = mix(lit, vec3(0.010, 0.020, 0.032), edge * 0.62);

        vec2 feet = vWorld.xz;
        float pool = exp(-dot(feet, feet) * 0.62) * step(0.0, vWorld.y);
        lit += vec3(0.50, 0.66, 0.62) * pool * (0.17 + 0.04 * uPulse) * (1.0 - marks.x * 0.5);
        vec3 toWarm = uWarm.xyz - vWorld;
        lit += uEmber * (0.10 + albedo) * uWarm.w * exp(-dot(toWarm, toWarm) * 0.055) * (1.0 - marks.x * 0.5);
        lit += uGlowTone * lightWaves(up) * 0.34 * (0.6 + marks.x);
        lit += albedo * gloryPassed(vWorld) * 0.55 + uGlowTone * gloryRing(vWorld) * 0.32;
        gl_FragColor = vec4(lit, 1.0);
      }`
  });

/** A patch lying on the curve of the ground: thin roots under the small trees, and the light they stand in. */
export const createThreadGeometry = () => {
  const around = 20;
  const positions = [0, 0.03, 0];
  for (const reach of [0.5, 1]) {
    for (let i = 0; i < around; i += 1) {
      const theta = (i / around) * Math.PI * 2;
      const r = reach * 1.55;
      positions.push(Math.cos(theta) * r, 0.03 - (r * r) / (2 * PLANET_RADIUS), Math.sin(theta) * r);
    }
  }
  const indices: number[] = [];
  for (let i = 0; i < around; i += 1) {
    const j = (i + 1) % around;
    const [a, b, c, d] = [1 + i, 1 + j, 1 + around + i, 1 + around + j];
    indices.push(0, b, a, a, b, c, b, d, c);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  return geometry;
};

/** aTrait: x how awake, y phase, z nod. They grow outwards with the light.
 * Quiet on purpose: nothing on the ground may be brighter than the path. */
// Laid on the earth before anything that grows is drawn, so its light never lies
// over a trunk: that is why it does not call itself transparent.
// In the shader, from top to bottom:
// - Judged a little nearer than it is, so a small hill never cuts it.
//   It never divides by the depth, which is zero beside the camera.
// - Constant width on the ground, thinner towards the end, where the two edges would meet.
// - On every beat a little light walks outwards. Inside it `behind` is negative: no `pow`.
export const createThreadMaterial = (uniforms: WorldUniforms) =>
  new ShaderMaterial({
    name: 'forest-threads',
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
    blending: AdditiveBlending,
    uniforms: { uDetail: uniforms.uDetail, uPatina: uniforms.uPatina, uPulse: uniforms.uPulse, uTime: uniforms.uTime, uGlowTone: { value: new Color('#6fcdb4') } },
    vertexShader: /* glsl */ `
      attribute vec4 aTrait; varying vec2 vAt; varying vec4 vTrait;
      void main() {
        vAt = position.xz / 1.55; vTrait = aTrait;
        vec4 view = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * view;
        float closer = 1.0 - 0.30 / length(view.xyz);
        gl_Position.z = (projectionMatrix * vec4(view.xyz * closer, 1.0)).z / closer;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDetail; uniform sampler2D uPatina; uniform float uPulse; uniform float uTime; uniform vec3 uGlowTone;
      varying vec2 vAt; varying vec4 vTrait;
      float threads(float turn, float r, float count, float seed) {
        float bend = (texture2D(uPatina, vec2(r * 0.35 + seed, seed * 3.1)).r - 0.5) * 1.9 * r;
        float lane = fract(turn * count + bend) - 0.5;
        float wide = abs(lane) / count * 6.2832 * r;
        return 1.0 - smoothstep(0.006, max(0.034 * (1.15 - r), 0.0061), wide);
      }
      void main() {
        float r = length(vAt);
        float turn = atan(vAt.y, vAt.x + 0.000001) / 6.2831853 + 0.5;
        float reach = clamp(vTrait.x, 0.0, 1.0) * 1.05;
        float grown = (1.0 - smoothstep(reach - 0.28, reach, r)) * smoothstep(0.02, 0.2, vTrait.x);
        float lines = threads(turn, r, 7.0, vTrait.y) * (1.0 - smoothstep(0.25, 0.78, r));
        float grain = 0.55 + 0.6 * texture2D(uDetail, vAt * 0.6 + vTrait.y).r;
        float behind = (r - (1.0 - uPulse) * 1.1) * 5.0;
        float walk = exp(-behind * behind) * 0.55;
        float wash = exp(-r * r * 5.5) * 0.24 + exp(-r * r * 26.0) * 0.18;
        float power = grown * (lines * grain * (0.10 + 0.4 * walk) + wash * grain * 0.8) + vTrait.z * exp(-r * r * 7.0) * 0.25;
        gl_FragColor = vec4(uGlowTone * power * (1.0 - smoothstep(0.8, 1.0, r)), 1.0);
      }`
  });
