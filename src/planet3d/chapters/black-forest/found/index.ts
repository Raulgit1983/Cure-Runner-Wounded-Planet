import { AdditiveBlending, BackSide, Color, Group, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, TorusGeometry } from 'three';
import type { FoundObject, Kit } from '../../../contracts';

/**
 * A plain ring of pale light. What is found in the forest is Raúl's to decide,
 * so this has no symbol and no name on purpose. When he decides, his object
 * takes the place of this file and nothing else changes.
 */
const PALE = '#dfe8e0';
/** Whole height of the ring, in units. */
const SIZE = 0.9;
const HALO = 3.2;
/** On a phone held sideways he meets it in front of the eye tree: half a ring to the right it has sky behind it. */
const SIDEWAYS = { right: SIZE * 0.62, up: SIZE * 0.12 };

export const createFound = ({ disposer }: Kit): FoundObject => {
  const node = new Group();
  const wide = 0.075;
  const ring = new TorusGeometry(SIZE / 2 - wide, wide, 10, 44);
  const body = new Mesh(disposer.add(ring), disposer.add(new MeshBasicMaterial({ color: PALE })));
  const line = new Mesh(
    disposer.add(new TorusGeometry(SIZE / 2 - wide, wide + 0.034, 8, 44)),
    disposer.add(new MeshBasicMaterial({ color: '#0b1420', side: BackSide }))
  );
  const power = { value: 0 };
  const halo = new Mesh(
    disposer.add(new PlaneGeometry(HALO, HALO)),
    disposer.add(
      new ShaderMaterial({
        name: 'forest-found-light',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uPower: power, uTone: { value: new Color(PALE) } },
        vertexShader: `varying vec2 vAt; void main() { vAt = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        // Inside the ring `gap` is negative, so it is multiplied out: no `pow`.
        fragmentShader: /* glsl */ `
          uniform float uPower; uniform vec3 uTone; varying vec2 vAt;
          void main() {
            float r = length(vAt);
            float gap = (r - ${(SIZE / HALO).toFixed(3)}) * 5.5;
            float around = exp(-gap * gap) * 0.34 + exp(-r * r * 6.0) * 0.16;
            gl_FragColor = vec4(uTone * around * uPower * (1.0 - smoothstep(0.7, 1.0, r)), 1.0);
          }`
      })
    )
  );
  halo.renderOrder = 3;
  const turning = new Group();
  turning.add(line, body);
  node.add(halo, turning);
  node.visible = false;
  return {
    node,
    shown: 0,
    glow: 0,
    update(time, _seconds, camera, calm) {
      node.visible = this.shown > 0.01;
      node.quaternion.copy(camera.quaternion);
      const aside = camera.aspect > 1.2 ? 1 : 0;
      turning.position.set(SIDEWAYS.right * aside, SIDEWAYS.up * aside, 0);
      halo.position.copy(turning.position);
      turning.rotation.y = calm ? 0 : Math.sin(time * 1.1) * 0.4;
      turning.rotation.x = calm ? 0 : Math.sin(time * 0.8) * 0.18;
      power.value = 0.4 + 0.6 * this.glow;
    }
  };
};
