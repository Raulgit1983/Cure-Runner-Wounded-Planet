import { AdditiveBlending, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import type { Kit } from '../../contracts';

/**
 * The light of each world of the gathering on the sky behind it. Light things,
 * and the only ones there with a shader of their own: made with the shore, so
 * that it is compiled behind the veil and not in the middle of the song.
 */
export interface Glow {
  readonly mesh: Mesh;
  readonly power: { value: number };
}

export const createGlows = ({ disposer }: Kit, count: number): readonly Glow[] => {
  const plane = disposer.add(new PlaneGeometry(2, 2));
  return Array.from({ length: count }, () => {
    const power = { value: 0 };
    const mesh = new Mesh(
      plane,
      disposer.add(
        new ShaderMaterial({
          name: 'planet3d-gathering-glow',
          transparent: true,
          depthWrite: false,
          blending: AdditiveBlending,
          uniforms: { uPower: power },
          vertexShader: `varying vec2 vAt; void main() { vAt = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `uniform float uPower; varying vec2 vAt;
          void main() {
            float r = length(vAt);
            gl_FragColor = vec4(vec3(1.0, 0.84, 0.52) * exp(-r * r * 4.5) * (1.0 - smoothstep(0.5, 1.0, r)) * uPower, 1.0);
          }`
        })
      )
    );
    mesh.visible = false;
    return { mesh, power };
  });
};
