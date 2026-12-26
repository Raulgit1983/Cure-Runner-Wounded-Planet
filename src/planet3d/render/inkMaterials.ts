import { BackSide, Color, FrontSide, ShaderMaterial, type IUniform } from 'three';
import { planetPalette } from '../content/worldConfig';
import { LIGHT_SLOTS, WAVE_SLOTS, type WorldUniforms } from './worldUniforms';

/**
 * Lighting shared by every drawn surface: soft bands, pencil in the shadows.
 *
 * Phones do not forgive what the shading language leaves undefined: a power of
 * less than zero, the direction of nothing. One such pixel spoils the whole
 * picture, so in this file every base and every length has a floor.
 */
export const lightingGlsl = /* glsl */ `
  uniform vec3 uKeyDir;
  uniform vec3 uKey;
  uniform vec3 uRimDir;
  uniform vec3 uRim;
  uniform vec3 uFillSky;
  uniform vec3 uFillGround;
  uniform vec3 uAtmosphere;
  uniform float uPulse;
  uniform float uTime;
  uniform float uProgress;
  uniform vec4 uGlory;
  uniform float uPlain;

  float gloryAngle(vec3 world) { return acos(clamp(world.y / max(length(world), 0.000001), -1.0, 1.0)); }
  /** Light that stays where the finale's wave has already been. */
  float gloryPassed(vec3 world) {
    if (uGlory.y <= 0.0) return 0.0;
    float angle = gloryAngle(world);
    return smoothstep(angle - 0.05, angle + 0.55, uGlory.x) * uGlory.y;
  }
  float gloryRing(vec3 world) {
    if (uGlory.w <= 0.0) return 0.0;
    float away = gloryAngle(world) - uGlory.x;
    return uGlory.w * exp(-away * away * 34.0);
  }

  // marks: x = strokes, y = crossed strokes, z = paper grain
  vec3 pencilLight(vec3 albedo, vec3 n, vec3 view, vec3 marks) {
    float lambert = dot(n, uKeyDir);
    float jitter = (marks.x - 0.35) * 0.34 + (marks.z - 0.5) * 0.10;
    float half_ = smoothstep(-0.30, 0.22, lambert + jitter);
    float full = smoothstep(0.34, 0.74, lambert + jitter);
    float band = half_ * 0.62 + full * 0.38;
    vec3 fill = mix(uFillGround, uFillSky, n.y * 0.5 + 0.5);
    vec3 lit = albedo * (fill * 1.05 + uKey * band);
    // Shadow is drawn, not just dark: crossed strokes thicken as light falls.
    lit *= 1.0 - (1.0 - band) * marks.y * 0.42;
    float facing = clamp(dot(n, view), 0.0, 1.0);
    float edge = pow(max(1.0 - facing, 0.0), 2.6);
    lit += uRim * edge * smoothstep(-0.25, 0.6, dot(n, uRimDir)) * (albedo * 0.8 + 0.2);
    return lit;
  }
`;

export const wavesGlsl = /* glsl */ `
  uniform vec4 uWave[${WAVE_SLOTS}];
  uniform float uWavePower[${WAVE_SLOTS}];
  float lightWaves(vec3 direction) {
    float sum = 0.0;
    for (int i = 0; i < ${WAVE_SLOTS}; i++) {
      if (uWavePower[i] <= 0.0) continue;
      float away = acos(clamp(dot(direction, uWave[i].xyz), -1.0, 1.0)) - uWave[i].w;
      sum += uWavePower[i] * exp(-away * away * 260.0);
    }
    return sum;
  }
`;

const swayGlsl = /* glsl */ `
  attribute float aSway;
  uniform float uSway;
  vec3 swayed(vec3 p) {
    float bend = aSway * aSway * uSway;
    return p + bend * vec3(
      sin(uTime * 0.9 + p.z * 0.35),
      cos(uTime * 0.7 + p.x * 0.30),
      sin(uTime * 0.8 + p.y * 0.33)
    );
  }
`;

const shared = (uniforms: WorldUniforms, extra: Record<string, IUniform> = {}) => ({
  ...uniforms,
  ...extra
});

export interface ToonOptions {
  /** World units of sway at the loose end. */
  sway?: { value: number };
  /** Texture repeats per world unit. */
  markScale?: number;
  /** Colour of the world's light. */
  core?: string;
  /** How the light value of the vertex is turned into emission. */
  glow?: 'metal' | 'root' | 'crystal';
}

/**
 * Drawn solid: vertex colour, pencil marks, soft bands and an emissive term.
 * Geometry comes from `GeometryBuilder` (aHull, aLight, aAlong, aSway).
 */
export const createToonMaterial = (
  uniforms: WorldUniforms,
  options: ToonOptions = {}
) => {
  const glow = options.glow ?? 'metal';
  return new ShaderMaterial({
    name: `planet3d-toon-${glow}`,
    side: FrontSide,
    vertexColors: true,
    uniforms: shared(uniforms, {
      uSway: options.sway ?? { value: 0 },
      uMarkScale: { value: options.markScale ?? 0.4 },
      uCore: { value: new Color(options.core ?? planetPalette.core) }
    }),
    vertexShader: /* glsl */ `
      uniform float uTime;
      ${swayGlsl}
      uniform float uLight[${LIGHT_SLOTS}];
      attribute vec2 aMark;
      attribute vec2 aLight;
      attribute float aAlong;
      varying vec3 vColour;
      varying vec3 vNormalW;
      varying vec3 vWorld;
      varying vec3 vLocal;
      varying vec2 vMark;
      varying float vGlow;
      varying float vAlong;
      void main() {
        vec3 p = swayed(position);
        mat4 place_ = modelMatrix;
        #ifdef USE_INSTANCING
          place_ = modelMatrix * instanceMatrix;
        #endif
        vec4 world = place_ * vec4(p, 1.0);
        vWorld = world.xyz;
        vLocal = p;
        vec3 turned = mat3(place_) * normal;
        vNormalW = turned / max(length(turned), 0.000001);
        vColour = color;
        vMark = aMark;
        vAlong = aAlong;
        float a = aLight.x < 0.0 ? 0.0 : uLight[int(aLight.x + 0.5)];
        float b = aLight.y < 0.0 ? a : uLight[int(aLight.y + 0.5)];
        vGlow = mix(a, b, aAlong);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      ${lightingGlsl}
      ${wavesGlsl}
      uniform sampler2D uDetail;
      uniform sampler2D uPatina;
      uniform float uMarkScale;
      uniform vec3 uCore;
      varying vec3 vColour;
      varying vec3 vNormalW;
      varying vec3 vWorld;
      varying vec3 vLocal;
      varying vec2 vMark;
      varying float vGlow;
      varying float vAlong;
      void main() {
        vec3 n = vNormalW / max(length(vNormalW), 0.000001);
        vec3 toLens = cameraPosition - vWorld;
        vec3 view = toLens / max(length(toLens), 0.000001);
        vec3 marks = texture2D(uDetail, vMark * uMarkScale).rgb;
        vec3 patina = texture2D(uPatina, vMark * 0.09 + 0.3).rgb;
        vec3 albedo = vColour * (0.80 + patina.r * 0.38);
        albedo *= 1.0 - marks.x * 0.24;
        vec3 emission = vec3(0.0);
        float light = vGlow;
        ${
          glow === 'metal'
            ? `
        albedo = mix(albedo, vec3(0.42, 0.17, 0.11), smoothstep(0.62, 0.82, patina.g) * 0.45);
        albedo *= mix(0.80, 1.16, light);
        vec3 up = vLocal / max(length(vLocal), 0.000001);
        float side = 1.0 - clamp(dot(n, vWorld / max(length(vWorld), 0.000001)), 0.0, 1.0);
        emission += uCore * light * (side * side) * (0.10 + 0.07 * uPulse);
        emission += uCore * lightWaves(up) * 0.75;
        emission += albedo * gloryPassed(vWorld) * 0.34 + uCore * gloryRing(vWorld) * 0.7;
        `
            : ''
        }
        ${
          glow === 'root'
            ? `
        // Light climbs each root as the planet wakes, then keeps travelling.
        float reach = smoothstep(vAlong - 0.25, vAlong, light * 1.3) * step(0.0005, vAlong);
        float travel = pow(clamp(0.5 + 0.5 * sin(vAlong * 15.0 - uTime * 1.7), 0.0, 1.0), 14.0);
        float vein = smoothstep(0.18, 0.55, marks.x);
        emission += uCore * reach * (vein * 0.16 + travel * 0.55);
        float climb = vAlong - uGlory.z;
        emission += uCore * uGlory.y * (exp(-climb * climb * 45.0) * 1.1 + 0.12 * step(vAlong, uGlory.z) * vein);
        emission += albedo * uGlory.y * 0.35;
        albedo = mix(albedo, vec3(0.36, 0.47, 0.36), reach * vAlong * 0.55);
        `
            : ''
        }
        ${
          glow === 'crystal'
            ? `
        float inner = pow(max(1.0 - clamp(dot(n, view), 0.0, 1.0), 0.0), 1.4);
        emission += vColour * (0.24 + 0.34 * inner) * (0.8 + 0.25 * uProgress);
        `
            : ''
        }
        vec3 colour = pencilLight(albedo, n, view, marks) + emission;
        gl_FragColor = vec4(colour, 1.0);
      }
    `
  });
};

/** Ink outline by inverted hull. Thickness grows slightly with distance. */
export const createInkHullMaterial = (
  uniforms: WorldUniforms,
  options: { thickness?: number; sway?: { value: number }; colour?: string } = {}
) =>
  new ShaderMaterial({
    name: 'planet3d-ink-hull',
    side: BackSide,
    uniforms: {
      uTime: uniforms.uTime,
      uAtmosphere: uniforms.uAtmosphere,
      uSway: options.sway ?? { value: 0 },
      uThickness: { value: options.thickness ?? 0.022 },
      uInk: { value: new Color(options.colour ?? planetPalette.ink) }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uThickness;
      ${swayGlsl}
      attribute vec3 aHull;
      void main() {
        mat4 place_ = modelMatrix;
        #ifdef USE_INSTANCING
          place_ = modelMatrix * instanceMatrix;
        #endif
        vec4 world = place_ * vec4(swayed(position), 1.0);
        float away = distance(cameraPosition, world.xyz);
        vec3 out_ = mat3(place_) * aHull;
        world.xyz += out_ / max(length(out_), 0.000001) * (uThickness + away * 0.0011);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uInk;
      void main() { gl_FragColor = vec4(uInk, 1.0); }
    `
  });
