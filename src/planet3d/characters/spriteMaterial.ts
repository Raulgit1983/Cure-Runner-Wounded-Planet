import {
  CustomBlending,
  LinearFilter,
  LinearMipmapLinearFilter,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  SRGBColorSpace,
  TextureLoader,
  type Texture
} from 'three';
import type { Disposer } from '../render/disposer';

/** Loads a drawing untouched; premultiplied so its ink edge never fringes. */
export const loadDrawing = async (url: string, anisotropy: number, disposer: Disposer) => {
  const texture = disposer.add(await new TextureLoader().loadAsync(url));
  texture.colorSpace = SRGBColorSpace;
  texture.premultiplyAlpha = true;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = anisotropy;
  return texture;
};

/**
 * A drawing in the 3D world, in its own colours: no light or tint is applied.
 * `uMirror` turns it like a sheet of paper (-1..1), never stretches it.
 */
export const createSpriteMaterial = (texture: Texture) =>
  new ShaderMaterial({
    name: 'planet3d-drawing',
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    uniforms: { uMap: { value: texture }, uMirror: { value: 1 }, uOpacity: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        vec4 map = texture2D(uMap, vUv, -0.4);
        if (map.a < 0.01) discard;
        gl_FragColor = map * uOpacity;
      }
    `
  });
