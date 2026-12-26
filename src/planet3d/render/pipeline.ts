import {
  Color,
  HalfFloatType,
  LinearSRGBColorSpace,
  NoToneMapping,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type Scene
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { QualitySettings } from '../core/qualityLadder';
import type { WorldUniforms } from './worldUniforms';

/**
 * Scene -> half-resolution bloom of what is brighter than paper white -> one
 * final pass (miniature blur, grade, film shoulder, paper, vignette, sRGB).
 *
 * The multisampled picture is resolved exactly once: bloom is added to a plain
 * copy. Blending into the multisampled target would make a phone load and
 * resolve all of its samples a second time.
 *
 * The film curve leaves everything below 0.72 exactly as it is and only rolls
 * off the lights, keeping hue. A full ACES curve would shift Mateo's drawings.
 *
 * No pixel of the scene is trusted. A shader that asks a phone's GPU for
 * something undefined (the power of a negative number, a square root below
 * zero) writes a pixel that is not a number, and on an iPhone a few of them near
 * the hero washed the whole picture out to white: the bloom of three.js turns
 * such a pixel into the brightest light there is and spreads it over the
 * screen, and the grain then grew with that light. So every pass cleans what it
 * reads (`FINITE`), and the grain stops growing where the picture is white.
 */
export interface Pipeline {
  readonly renderer: WebGLRenderer;
  setSize(width: number, height: number, quality: QualitySettings): void;
  /** `wide`: 0..1, how far out the camera is. From afar everything is in focus. */
  render(wide: number): void;
  /** DEV only: draws the scene and says what it really wrote, before any cleaning. */
  measure?(): Light;
  dispose(): void;
}

/** What the scene wrote into the picture, before the bloom. */
export interface Light {
  /** The brightest and the darkest value that is a number, and the pixel each is in, counted from the top left. */
  most: number;
  least: number;
  mostAt: [number, number];
  leastAt: [number, number];
  /** Pixels that are not a number, or are infinite. */
  lost: number;
  /** Pixels over the ceiling. */
  over: number;
  pixels: number;
}

/**
 * The brightest light the picture keeps. Measured over whole runs of the four
 * chapters (`__planet3d.light()`), the brightest pixel of a frame is under 16 in
 * 99 frames of 100 and reaches 33 once, in one pixel, as an ending opens. The
 * film curve shows anything over 5 as white anyway, so the ceiling only limits
 * how much one pixel can give to the bloom.
 */
export const CEILING = 32;

/**
 * `finite(c)`: black for a pixel that is not a number or is infinite, and
 * nothing under 0 or over the ceiling.
 *
 * The test on the bits is the one that holds everywhere, and must stay. Safari
 * compiles shaders with fast math, where `isnan`, `min`, `max` and `clamp` may
 * be folded away for a value "that cannot be NaN"; whole numbers are never
 * treated so.
 *
 * `also`: calling `isnan` and `isinf` as well makes Safari 18.2 and later switch
 * fast math off for the whole program (before that version they may be folded
 * away). That is wanted in the two small passes and not in the final one, whose
 * loop of twelve samples would run slower for it.
 */
const finiteGlsl = (also: boolean) => /* glsl */ `
  vec3 finite(vec3 c) {
    bvec3 lost = equal(floatBitsToUint(c) & uvec3(0x7f800000u), uvec3(0x7f800000u));
    if (any(lost)${also ? ' || any(isnan(c)) || any(isinf(c))' : ''}) return vec3(0.0);
    return clamp(c, 0.0, ${CEILING.toFixed(1)});
  }
`;
const FINITE = finiteGlsl(true);

const FLAT_VERTEX = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const createFinalMaterial = (uniforms: WorldUniforms) =>
  new ShaderMaterial({
    name: 'planet3d-final',
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tDiffuse: { value: null },
      uTexel: { value: new Vector2() },
      uTilt: { value: 1 },
      uGrainTime: { value: 0 },
      uAspect: { value: 1 },
      uDetail: uniforms.uDetail,
      uShadowTint: uniforms.uShadowTint,
      uLightTint: uniforms.uLightTint,
      uVignette: { value: new Color('#0b0a1c') }
    },
    vertexShader: FLAT_VERTEX,
    // Without multisampling the scene is drawn straight into the picture this
    // pass reads, so it cleans the sample it takes. The miniature blur takes
    // twelve more and trusts them: it only runs where the resolve has cleaned the
    // picture already (see `setSize`). The grain thins out towards white and
    // stops there: over a light of 2 it would turn inside out and grow with the
    // light, which is what made the speckles.
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse; uniform sampler2D uDetail;
      uniform vec2 uTexel; uniform float uTilt; uniform float uGrainTime; uniform float uAspect;
      uniform vec3 uShadowTint; uniform vec3 uLightTint; uniform vec3 uVignette;
      varying vec2 vUv;
      ${finiteGlsl(false)}

      vec3 film(vec3 c) {
        float peak = max(c.r, max(c.g, c.b));
        const float knee = 0.72;
        if (peak > knee) {
          float over = peak - knee;
          float rolled = knee + (1.0 - knee) * (over / (over + (1.0 - knee) * 1.25));
          c *= rolled / peak;
          c = mix(c, vec3(rolled), smoothstep(1.2, 5.0, peak) * 0.55);
        }
        return c;
      }

      void main() {
        vec3 colour = finite(texture2D(tDiffuse, vUv).rgb);
        if (uTilt > 0.0) {
          // Miniature look: the ground nearest to us falls out of focus. Never the
          // top: Tiburoncin flies there, and a high jump ends there.
          float away = smoothstep(0.30, 0.52, 0.50 - vUv.y);
          float radius = away * away * uTilt;
          if (radius > 0.001) {
            vec3 sum = colour;
            float turn = fract(sin(dot(gl_FragCoord.xy, vec2(41.3, 289.1))) * 7758.545) * 6.2832;
            for (int i = 0; i < 12; i++) {
              float k = float(i) + 0.5;
              float r = sqrt(max(k / 12.0, 0.0));
              float a = k * 2.39996 + turn;
              sum += min(texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * r * radius * uTexel).rgb, vec3(3.0));
            }
            colour = sum / 13.0;
          }
        }
        float luma = dot(colour, vec3(0.2126, 0.7152, 0.0722));
        colour *= mix(uShadowTint, uLightTint, smoothstep(0.02, 0.6, luma));
        vec2 p = (vUv - 0.5) * vec2(min(uAspect, 1.0) * 0.5 + 0.5, 1.0);
        float corner = smoothstep(0.32, 0.86, length(p) * 1.12);
        colour = mix(colour, uVignette, corner * 0.52);
        colour = film(colour);
        vec3 display = mix(colour * 12.92, 1.055 * pow(max(colour, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, colour));
        // Paper under everything, plus a breath of moving grain that also
        // hides gradient banding.
        vec2 pixel = gl_FragCoord.xy;
        float paper = texture2D(uDetail, pixel / 512.0).b - 0.5;
        float grain = fract(sin(dot(pixel + uGrainTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        display += (paper * 0.030 + grain * 0.022) * (0.5 + 0.5 * (1.0 - clamp(luma, 0.0, 2.0)));
        gl_FragColor = vec4(display, 1.0);
      }
    `
  });

export const createPipeline = (
  renderer: WebGLRenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  uniforms: WorldUniforms
): Pipeline => {
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  // Counts add up over the passes of one frame.
  renderer.info.autoReset = false;
  const canFloat =
    renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float');
  const type = canFloat ? HalfFloatType : UnsignedByteType;
  /** Drawn directly without multisampling, or filled from `drawn` with it. */
  const picture = new WebGLRenderTarget(1, 1, { type });
  let drawn: WebGLRenderTarget | null = null;
  const bloom = new UnrealBloomPass(new Vector2(2, 2), 0.52, 0.66, 1.0);
  (bloom.highPassUniforms as Record<string, { value: number }>).smoothWidth.value = 0.35;
  // The bloom's own first pass clamps what it reads to 65504, which turns an
  // infinite pixel, and on some GPUs one that is not a number, into the
  // brightest light there is. Ours gives the same picture for every real light.
  bloom.materialHighPassFilter.name = 'planet3d-bright';
  bloom.materialHighPassFilter.fragmentShader = /* glsl */ `
    uniform sampler2D tDiffuse; uniform float luminosityThreshold; uniform float smoothWidth;
    varying vec2 vUv;
    ${FINITE}
    void main() {
      vec3 c = finite(texture2D(tDiffuse, vUv).rgb);
      float light = dot(c, vec3(0.2126, 0.7152, 0.0722));
      gl_FragColor = vec4(c, 1.0) * smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, light);
    }
  `;
  /**
   * Pixel for pixel, with no filter: a filter that weighs a lost neighbour by
   * zero still loses the pixel, since zero times "not a number" is not a number.
   */
  const copy = (name: string, colour: string) =>
    new ShaderMaterial({
      name,
      depthTest: false,
      depthWrite: false,
      uniforms: { tDiffuse: { value: null } },
      vertexShader: FLAT_VERTEX,
      fragmentShader: `uniform sampler2D tDiffuse; ${FINITE} void main() {
        vec3 c = texelFetch(tDiffuse, ivec2(gl_FragCoord.xy), 0).rgb; gl_FragColor = vec4(${colour}, 1.0); }`
    });
  const copyMaterial = copy('planet3d-resolve', 'finite(c)');
  const finalMaterial = createFinalMaterial(uniforms);
  const quad = new FullScreenQuad(finalMaterial);

  let frame = 0;
  let tilt = 0;
  const drawScene = (resolve: ShaderMaterial) => {
    renderer.setRenderTarget(drawn ?? picture);
    renderer.render(scene, camera);
    if (!drawn) return;
    resolve.uniforms.tDiffuse.value = drawn.texture;
    quad.material = resolve;
    renderer.setRenderTarget(picture);
    quad.render(renderer);
  };

  let measure: Pipeline['measure'];
  let raw: ShaderMaterial | null = null;
  if (import.meta.env.DEV) {
    const plain = (raw = copy('planet3d-raw', 'c'));
    /** A half float, as the picture stores it. */
    const half = (bits: number) => {
      const exponent = (bits >> 10) & 31;
      const part = (bits & 1023) / 1024;
      const sign = bits & 0x8000 ? -1 : 1;
      if (exponent === 31) return part ? NaN : sign * Infinity;
      return sign * (exponent ? 2 ** (exponent - 15) * (1 + part) : 2 ** -14 * part);
    };
    measure = () => {
      renderer.info.reset();
      drawScene(plain);
      const { width, height } = picture;
      const stored = canFloat ? new Uint16Array(width * height * 4) : new Uint8Array(width * height * 4);
      renderer.readRenderTargetPixels(picture, 0, 0, width, height, stored);
      renderer.setRenderTarget(null);
      const light: Light = {
        most: -Infinity,
        least: Infinity,
        mostAt: [0, 0],
        leastAt: [0, 0],
        lost: 0,
        over: 0,
        pixels: width * height
      };
      /** Rows are stored from the bottom. */
      const where = (i: number): [number, number] => [(i / 4) % width, height - 1 - Math.floor(i / 4 / width)];
      for (let i = 0; i < stored.length; i += 4) {
        let lost = false;
        let over = false;
        for (let channel = 0; channel < 3; channel += 1) {
          const value = canFloat ? half(stored[i + channel]) : stored[i + channel] / 255;
          if (!Number.isFinite(value)) lost = true;
          else {
            if (value > light.most) [light.most, light.mostAt] = [value, where(i)];
            if (value < light.least) [light.least, light.leastAt] = [value, where(i)];
            if (value > CEILING) over = true;
          }
        }
        if (lost) light.lost += 1;
        else if (over) light.over += 1;
      }
      return light;
    };
  }

  return {
    renderer,
    measure,
    setSize(width, height, quality) {
      const ratio = Math.min(window.devicePixelRatio || 1, quality.maxPixelRatio);
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      const w = Math.max(1, Math.floor(width * ratio));
      const h = Math.max(1, Math.floor(height * ratio));
      picture.setSize(w, h);
      if (drawn && drawn.samples !== quality.samples) {
        drawn.dispose();
        drawn = null;
      }
      if (quality.samples > 0) {
        drawn ??= new WebGLRenderTarget(w, h, { type, samples: quality.samples });
        drawn.setSize(w, h);
      }
      bloom.setSize(w * quality.bloomScale, h * quality.bloomScale);
      const local = finalMaterial.uniforms;
      local.tDiffuse.value = picture.texture;
      local.uTexel.value.set(1 / w, 1 / h);
      // Only over a picture the resolve has cleaned: the blur does not clean what it reads.
      tilt = quality.tiltShift && quality.samples > 0 ? 4.5 * ratio : 0;
      local.uAspect.value = width / height;
    },
    render(wide) {
      finalMaterial.uniforms.uTilt.value = tilt * (1 - wide);
      frame = (frame + 1) % 512;
      finalMaterial.uniforms.uGrainTime.value = uniforms.uTime.value === 0 ? 0 : frame * 0.37;
      renderer.info.reset();
      drawScene(copyMaterial);
      bloom.render(renderer, picture, picture, 0, false);
      quad.material = finalMaterial;
      renderer.setRenderTarget(null);
      quad.render(renderer);
    },
    dispose() {
      bloom.dispose();
      copyMaterial.dispose();
      raw?.dispose();
      finalMaterial.dispose();
      quad.dispose();
      drawn?.dispose();
      picture.dispose();
    }
  };
};
