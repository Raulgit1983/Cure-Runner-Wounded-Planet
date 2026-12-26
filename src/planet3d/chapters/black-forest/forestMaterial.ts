import { BackSide, Color, FrontSide, ShaderMaterial, Vector3, Vector4 } from 'three';
import { lightingGlsl } from '../../render/inkMaterials';
import type { WorldUniforms } from '../../render/worldUniforms';

/** What the whole forest shares on top of the world's own light. */
export const createForestUniforms = () => ({
  /** The hero's eyes, a little late: everybody looks there. */
  uHero: { value: new Vector3() },
  /** 0..1: notes caught in a row. The grass leans in. */
  uLean: { value: 0 },
  /** 0..1: how far the wind and the breathing go. Less in reduced motion. */
  uMotion: { value: 1 },
  /** Mouth that is breathing out: place, and how strongly it warms the air. */
  uWarm: { value: new Vector4(0, 0, 0, 0) },
  /** Night air between us and what is far. 0 in the shots of the whole world. */
  uFog: { value: 1 }
});
export type ForestUniforms = ReturnType<typeof createForestUniforms>;

export const FOREST_INK = '#070b14';
/** Light of the fungi, the threads and the lanterns. */
export const GLOW = '#8ff0cf';
export const EMBER = '#ff7a22';

/**
 * How a copy moves, and what its four numbers mean:
 * tree   x mouth open, y breath -1..1, z light around it, w its own phase
 * plant  x how open, y nod after a note, z phase, w extra light
 * spear  x phase, y light around it
 * still  x light around it
 * thorn  x how far it has risen, y how cool it is, z phase, w how crushed
 */
export type ForestKind = 'tree' | 'plant' | 'spear' | 'still' | 'thorn';

const moves: Record<ForestKind, string> = {
  // Shut, the mouth is an almond of small teeth, as he drew it; open, the whole drawing.
  tree: /* glsl */ `
    vec3 moved(vec3 p) {
      if (aBone > 1.5) {
        float across = min(1.0, abs(p.x) / 0.92);
        float slit = 0.30 * sqrt(1.0 - across * across);
        p.y += aLight.x * mix(slit, 1.0, aTrait.x) + aLight.y * mix(0.50, 1.0, aTrait.x);
        p.x *= mix(1.10, 1.0, aTrait.x);
      } else if (aBone > 0.5) {
        p.xy *= 1.0 + 0.016 * aTrait.y;
        p.z *= 1.0 + 0.04 * aTrait.y;
      }
      return p;
    }
    vec3 windy(vec3 world) {
      float sway = aSway * uMotion * 0.10;
      return world + sway * vec3(sin(uTime * 0.7 + aTrait.w * 6.28 + position.y * 0.3), 0.0, 0.0);
    }`,
  plant: /* glsl */ `
    vec3 moved(vec3 p) {
      float open = aTrait.x;
      p.y *= mix(0.55, 1.0, open) * (1.0 + 0.10 * aTrait.y);
      p.xz *= mix(0.72, 1.0, open) * (1.0 - 0.05 * aTrait.y);
      return p;
    }
    vec3 windy(vec3 world) { return world; }`,
  // With notes in a row the grass leans in to see him pass.
  spear: /* glsl */ `
    vec3 moved(vec3 p) { return p; }
    vec3 windy(vec3 world) {
      float bend = aAlong * aAlong;
      float near = exp(-world.x * world.x * 0.045);
      float wind = sin(uTime * 1.1 + aTrait.x * 6.28 + world.x * 0.5) * 0.09 * uMotion;
      world.z -= sign(world.z) * bend * uLean * near * 0.42;
      world.x += bend * wind;
      return world;
    }`,
  still: /* glsl */ `
    vec3 moved(vec3 p) { return p; }
    vec3 windy(vec3 world) { return world; }`,
  // In the shader, from top to bottom:
  // - Up out of the ground; when it is touched it folds down.
  // - The tips tremble slowly, never far from where they are.
  thorn: /* glsl */ `
    vec3 moved(vec3 p) {
      p.y = mix(-0.35, p.y, aTrait.x) * mix(1.0, 0.24, aTrait.w);
      p.xz *= mix(0.55, 1.0, aTrait.x) * (1.0 + 0.35 * aTrait.w);
      p.x += aAlong * aAlong * sin(uTime * 1.7 + aTrait.z * 6.28 + p.z * 2.0) * 0.045 * uMotion;
      return p;
    }
    vec3 windy(vec3 world) { return world; }`
};

export const placeGlsl = (kind: ForestKind) => /* glsl */ `
  uniform float uTime; uniform float uLean; uniform float uMotion;
  attribute vec2 aLight; attribute float aBone; attribute float aAlong; attribute float aSway;
  attribute vec4 aTrait;
  ${moves[kind]}
`;

// In the shader, from top to bottom:
// - Two pencils, as in his coloured sheet: dark strokes, and light ones over them.
// - His trees are scribbled over and over, until no paper is left; blue lines run up the bark.
// - The caps of the fungi have pale spots, so that they are mushrooms from above too.
// - The ember at the bottom of the mouth breathes; it is never a flash.
export const createForestMaterial = (uniforms: WorldUniforms, forest: ForestUniforms, kind: ForestKind, markScale = 0.5) =>
  new ShaderMaterial({
    name: `forest-${kind}`,
    side: FrontSide,
    vertexColors: true,
    uniforms: { ...uniforms, ...forest, uMarkScale: { value: markScale }, uGlowTone: { value: new Color(GLOW) }, uEmber: { value: new Color(EMBER) } },
    vertexShader: /* glsl */ `
      ${placeGlsl(kind)}
      attribute vec2 aMark; attribute float aGlow;
      varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec2 vMark; varying float vGlow; varying vec4 vTrait; varying float vPart; varying vec2 vSkin;
      void main() {
        mat4 place = modelMatrix * instanceMatrix;
        vec4 world = place * vec4(moved(position), 1.0);
        world.xyz = windy(world.xyz);
        vWorld = world.xyz; vColour = color; vMark = aMark; vGlow = aGlow; vTrait = aTrait; vPart = aBone;
        vSkin = aLight;
        ${kind === 'tree' ? 'vSkin.x = 0.0; if (aBone > 1.5) vSkin.y = 0.0; if (vSkin.y > 0.5) vMark = position.xy * vec2(1.5, 0.55) + position.z * 0.6;' : ''}
        vNormalW = normalize(mat3(place) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      ${lightingGlsl}
      uniform sampler2D uDetail; uniform sampler2D uPatina;
      uniform float uMarkScale; uniform vec3 uGlowTone; uniform vec3 uEmber; uniform vec4 uWarm; uniform float uFog; uniform vec3 uSkyLow;
      varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec2 vMark; varying float vGlow; varying vec4 vTrait; varying float vPart; varying vec2 vSkin;
      void main() {
        vec3 n = normalize(vNormalW);
        vec3 view = normalize(cameraPosition - vWorld);
        vec3 marks = texture2D(uDetail, vMark * uMarkScale).rgb;
        vec3 fine = uPlain < 0.5 ? texture2D(uDetail, vMark.yx * uMarkScale * 1.7 + 0.31).rgb : marks.yxz;
        vec3 albedo = vColour * (1.10 - marks.x * 0.52);
        albedo += vColour * fine.x * 0.42;
        ${
          kind === 'tree'
            ? /* glsl */ `
          vec3 over = texture2D(uDetail, vMark * vec2(0.62, 0.50) + 0.17).rgb;
          vec3 dense = uPlain < 0.5 ? texture2D(uDetail, vMark.yx * vec2(0.95, 0.80) + 0.53).rgb : over.yxz;
          albedo *= 1.26 - over.x * 0.62;
          albedo *= 0.88 + dense.x * 0.50;
          albedo += vec3(0.010, 0.026, 0.060) * smoothstep(0.35, 0.75, dense.y);
          float vein = texture2D(uPatina, vec2(vMark.x * 0.30 + vTrait.w, vMark.y * 0.10)).g;
          vein = abs(fract(vMark.x * 1.1 + vein * 1.7) - 0.5);
          albedo = mix(albedo, vec3(0.016, 0.050, 0.150), vSkin.y * smoothstep(0.10, 0.03, vein) * (0.45 + 0.5 * dense.x));
          albedo *= 0.86 + 0.26 * (uPlain < 0.5 ? texture2D(uPatina, vMark * 0.11 + vTrait.w).r : 0.5);`
            : ''
        }
        vec3 lit = pencilLight(albedo, n, view, marks);
        lit = mix(lit, albedo, 0.16);
        vec3 emission = vec3(0.0);
        ${
          kind === 'tree'
            ? /* glsl */ `
          float open = vTrait.x;
          emission += uEmber * vGlow * (0.10 + 0.75 * open + 0.10 * open * uPulse);
          lit *= 1.0 + 0.30 * vTrait.z * step(vPart, 1.5);
        `
            : kind === 'plant'
              ? /* glsl */ `
          float open = clamp(vTrait.x, 0.0, 1.0);
          if (vSkin.x > 0.5) {
            float spot = smoothstep(0.27, 0.22, distance(vMark, vec2(0.10, 0.06)));
            for (int i = 0; i < 5; i++) {
              float turn = float(i) * 1.2566 + 0.5;
              spot = max(spot, smoothstep(0.20, 0.15, distance(vMark, vec2(cos(turn), sin(turn)) * 0.66) + 0.05 * sin(float(i) * 4.0)));
            }
            lit = mix(lit, mix(vec3(0.20, 0.38, 0.40), vec3(0.66, 0.80, 0.64), open) * (0.34 + 0.40 * uKey), spot * 0.85);
          }
          lit *= mix(0.72, 1.12, open);
          float front = clamp(dot(n, view), 0.0, 1.0);
          emission += mix(uGlowTone, vec3(1.0, 1.0, 0.86), 0.30 * front) * vGlow * open * (0.62 + 0.20 * uPulse + 0.6 * vTrait.y + 0.7 * vTrait.w);
        `
              : kind === 'spear'
                ? /* glsl */ `lit += uGlowTone * vTrait.y * smoothstep(0.35, 1.0, vColour.g * 2.2) * 0.13;`
                : /* glsl */ `lit += albedo * vTrait.x * 0.25;`
        }
        vec3 toWarm = uWarm.xyz - vWorld;
        emission += uEmber * albedo * uWarm.w * exp(-dot(toWarm, toWarm) * 0.09) * (0.35 + 0.65 * max(0.0, dot(n, normalize(toWarm))));
        emission += albedo * (gloryPassed(vWorld) * 0.28 + gloryRing(vWorld) * 0.8);
        vec3 colour = lit + emission;
        float far = clamp((distance(cameraPosition, vWorld) - 13.0) / 17.0, 0.0, 1.0);
        colour = mix(colour, uSkyLow, far * far * 0.62 * uFog);
        gl_FragColor = vec4(colour, 1.0);
      }`
  });

/** The ink around it, moved exactly like the shape. */
export const createForestInk = (uniforms: WorldUniforms, forest: ForestUniforms, kind: ForestKind, thickness: number) =>
  new ShaderMaterial({
    name: `forest-ink-${kind}`,
    side: BackSide,
    uniforms: {
      uTime: uniforms.uTime, uSkyLow: uniforms.uSkyLow, uLean: forest.uLean, uMotion: forest.uMotion, uFog: forest.uFog,
      uThickness: { value: thickness }, uInk: { value: new Color(FOREST_INK) }
    },
    vertexShader: /* glsl */ `
      ${placeGlsl(kind)}
      uniform float uThickness;
      attribute vec3 aHull;
      varying float vAway;
      void main() {
        mat4 place = modelMatrix * instanceMatrix;
        vec4 world = place * vec4(moved(position), 1.0);
        world.xyz = windy(world.xyz);
        vAway = distance(cameraPosition, world.xyz);
        float line = uThickness + vAway * 0.0011;
        ${kind === 'tree' ? 'if (aLight.x < -0.5) line *= 0.55 * (1.0 - aAlong) * smoothstep(0.1, 0.35, aAlong);' : ''}
        world.xyz += normalize(mat3(place) * aHull) * line;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uInk; uniform vec3 uSkyLow; uniform float uFog; varying float vAway;
      void main() {
        float far = clamp((vAway - 13.0) / 17.0, 0.0, 1.0);
        gl_FragColor = vec4(mix(uInk, uSkyLow, far * far * 0.5 * uFog), 1.0);
      }`
  });
