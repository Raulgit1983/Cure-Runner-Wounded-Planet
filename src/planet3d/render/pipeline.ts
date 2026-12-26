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
 */
export interface Pipeline {
  readonly renderer: WebGLRenderer;
  setSize(width: number, height: number, quality: QualitySettings): void;
  /** `wide`: 0..1, how far out the camera is. From afar everything is in focus. */
  render(wide: number): void;
  dispose(): void;
}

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
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse; uniform sampler2D uDetail;
      uniform vec2 uTexel; uniform float uTilt; uniform float uGrainTime; uniform float uAspect;
      uniform vec3 uShadowTint; uniform vec3 uLightTint; uniform vec3 uVignette;
      varying vec2 vUv;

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
        vec3 colour = texture2D(tDiffuse, vUv).rgb;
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
              float r = sqrt(k / 12.0);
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
        display += (paper * 0.030 + grain * 0.022) * (0.5 + 0.5 * (1.0 - luma));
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
  const copyMaterial = new ShaderMaterial({
    name: 'planet3d-resolve',
    depthTest: false,
    depthWrite: false,
    uniforms: { tDiffuse: { value: null } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv; void main() { gl_FragColor = texture2D(tDiffuse, vUv); }`
  });
  const finalMaterial = createFinalMaterial(uniforms);
  const quad = new FullScreenQuad(finalMaterial);

  let frame = 0;
  let tilt = 0;
  return {
    renderer,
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
      tilt = quality.tiltShift ? 4.5 * ratio : 0;
      local.uAspect.value = width / height;
    },
    render(wide) {
      finalMaterial.uniforms.uTilt.value = tilt * (1 - wide);
      frame = (frame + 1) % 512;
      finalMaterial.uniforms.uGrainTime.value = uniforms.uTime.value === 0 ? 0 : frame * 0.37;
      renderer.info.reset();
      renderer.setRenderTarget(drawn ?? picture);
      renderer.render(scene, camera);
      if (drawn) {
        copyMaterial.uniforms.tDiffuse.value = drawn.texture;
        quad.material = copyMaterial;
        renderer.setRenderTarget(picture);
        quad.render(renderer);
      }
      bloom.render(renderer, picture, picture, 0, false);
      quad.material = finalMaterial;
      renderer.setRenderTarget(null);
      quad.render(renderer);
    },
    dispose() {
      bloom.dispose();
      copyMaterial.dispose();
      finalMaterial.dispose();
      quad.dispose();
      drawn?.dispose();
      picture.dispose();
    }
  };
};
