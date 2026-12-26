import { CustomBlending, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, SphereGeometry } from 'three';
import type { Kit } from '../contracts';
import { PLANET_RADIUS } from '../content/worldConfig';
import { clamp01, smoothstep } from '../core/random';

/**
 * The ring of light that leaves his feet and runs over the whole world to the
 * far side. A drawn line with a glow behind it, lying on any ground: the same
 * in every world, so that the child knows it when it comes.
 */
export interface LightRing {
  readonly node: Mesh;
  /** Angle it has reached, seen from the centre of the world; 0 or less: not there. */
  update(reached: number, calm: boolean): void;
}

export const createLightRing = ({ uniforms, disposer }: Kit): LightRing => {
  const reach = { value: 0 };
  const power = { value: 0 };
  const node = new Mesh(
    disposer.add(new SphereGeometry(PLANET_RADIUS + 0.22, 32, 24)),
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-ring-of-light',
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        uniforms: { uDetail: uniforms.uDetail, uReach: reach, uPower: power },
        vertexShader: `varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uDetail; uniform float uReach; uniform float uPower; varying vec3 vAt;
          void main() {
            vec3 at = normalize(vAt);
            float marks = texture2D(uDetail, at.xz * 1.3 + at.y * 0.4).r;
            float behind = uReach - acos(clamp(at.y, -1.0, 1.0)) + (marks - 0.35) * 0.05;
            // A bright line in front, gold after it, and a long soft floor of light.
            float line = smoothstep(-0.035, 0.0, behind) * (1.0 - smoothstep(0.045, 0.085, behind));
            float gold = smoothstep(0.03, 0.07, behind) * (1.0 - smoothstep(0.08, 0.20, behind));
            float glow = step(0.0, behind) * exp(-behind * 3.4) * 0.42;
            float cover = clamp(line * 0.95 + gold * 0.72 + glow, 0.0, 1.0) * (1.0 - marks * 0.25) * uPower;
            // Gold only in its own band: spread thin over a dark world, gold turns to mud.
            vec3 colour = mix(vec3(0.62, 0.98, 0.90), vec3(1.0, 0.74, 0.30), gold);
            colour = mix(colour, vec3(1.16, 1.08, 0.86), clamp(line + glow * (1.0 - smoothstep(0.05, 0.35, behind)) * 1.6, 0.0, 1.0));
            gl_FragColor = vec4(colour * cover, clamp(cover * 0.85, 0.0, 1.0));
          }`
      })
    )
  );
  node.renderOrder = 3;
  node.frustumCulled = false;
  node.visible = false;
  return {
    node,
    update(reached, calm) {
      node.visible = reached > 0.02 && reached < Math.PI;
      if (!node.visible) return;
      reach.value = reached;
      const share = clamp01(reached / Math.PI);
      power.value = (calm ? 0.45 : 1) * smoothstep(0.01, 0.05, share) * (1 - smoothstep(0.7, 1, share));
    }
  };
};
