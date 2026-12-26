import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Group, Mesh, Points, ShaderMaterial, SphereGeometry, type PerspectiveCamera } from 'three';
import type { Kit } from '../contracts';
import { between, createRandom } from '../core/random';

/** The night between two worlds: pencil washes, and stars that pass by. */
export interface NightSky {
  readonly node: Group;
  /** How far the hero has flown, in units to the right and up. */
  update(camera: PerspectiveCamera, right: number, up: number): void;
}

/** Room the passing stars fill in front of the lens; they wrap around in it. */
const ROOM = { x: 60, y: 60, near: 8, far: 60 };
const STARS = 260;

export const createNightSky = ({ uniforms, disposer }: Kit): NightSky => {
  // Straight up and straight down have no "around": the tiny step on x gives them one.
  const dome = new Mesh(
    disposer.add(new SphereGeometry(200, 24, 16)),
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-night',
        side: BackSide,
        depthWrite: false,
        depthTest: false,
        uniforms: { uPatina: uniforms.uPatina, uDetail: uniforms.uDetail },
        vertexShader: `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uPatina; uniform sampler2D uDetail; varying vec3 vDir;
          void main() {
            vec3 dir = normalize(vDir);
            float around = atan(dir.z, dir.x + 0.000001);
            float wash = texture2D(uPatina, vec2(around * 0.32, dir.y * 1.9)).r;
            float h = dir.y + (wash - 0.5) * 0.35;
            vec3 colour = mix(vec3(0.125, 0.085, 0.215), vec3(0.028, 0.032, 0.095), smoothstep(-0.42, 0.16, h));
            colour = mix(colour, vec3(0.010, 0.013, 0.045), smoothstep(0.1, 0.55, h));
            // A long pale brush stroke across it, like the clouds of the cover.
            float off = (h * 1.1 + around * 0.10 - 0.42) * 5.0;
            float band = exp(-off * off);
            colour += vec3(0.055, 0.050, 0.105) * band * smoothstep(0.3, 0.8, wash);
            float strokes = texture2D(uDetail, vec2(around * 1.7, dir.y * 3.4)).r;
            float cross_ = texture2D(uDetail, vec2(around * 2.3, dir.y * 4.1)).g;
            gl_FragColor = vec4(colour * (1.0 - strokes * 0.22 - cross_ * 0.10), 1.0);
          }`
      })
    )
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;

  const random = createRandom(512);
  const positions = new Float32Array(STARS * 3);
  const traits = new Float32Array(STARS * 2);
  for (let i = 0; i < STARS; i += 1) {
    positions.set([random() * ROOM.x, random() * ROOM.y, between(random, ROOM.near, ROOM.far)], i * 3);
    const drawn = i % 6 === 0 ? 1 : 0;
    traits.set([drawn ? between(random, 9, 15) : between(random, 1.8, 3.8), drawn], i * 2);
  }
  const geometry = disposer.add(new BufferGeometry());
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('aTraits', new BufferAttribute(traits, 2));
  const own = { uFlown: { value: [0, 0] }, uScale: { value: 1 } };
  const stars = new Points(
    geometry,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-passing-stars',
        transparent: false,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: own,
        vertexShader: /* glsl */ `
          uniform vec2 uFlown; uniform float uScale; attribute vec2 aTraits;
          varying float vPower; varying float vDrawn;
          void main() {
            // Placed in front of the lens itself, so they never run out.
            vec2 room = vec2(${ROOM.x.toFixed(1)}, ${ROOM.y.toFixed(1)});
            vec2 at = mod(position.xy - uFlown, room) - room * 0.5;
            gl_Position = projectionMatrix * vec4(at, -position.z, 1.0);
            vDrawn = aTraits.y;
            vPower = (1.0 - smoothstep(25.0, ${ROOM.far.toFixed(1)}, position.z)) * 0.6 + 0.4;
            gl_PointSize = aTraits.x * uScale;
          }`,
        fragmentShader: /* glsl */ `
          varying float vPower; varying float vDrawn;
          void main() {
            vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
            float dot_ = 1.0 - smoothstep(0.25, 1.0, length(p));
            float cross_ = (1.0 - smoothstep(0.0, 0.20, p.x * p.y * 3.2 + (p.x + p.y) * 0.14 - 0.02)) * (1.0 - smoothstep(0.4, 1.0, max(p.x, p.y)));
            gl_FragColor = vec4(vec3(1.0, 0.94, 0.82) * mix(dot_ * 0.7, cross_ * 1.1, vDrawn) * vPower, 1.0);
          }`
      })
    )
  );
  stars.renderOrder = -9;
  stars.frustumCulled = false;
  stars.onBeforeRender = (renderer) => {
    const target = renderer.getRenderTarget();
    own.uScale.value = (target ? target.height : renderer.domElement.height) / 844;
  };
  const node = new Group();
  node.add(dome, stars);
  return {
    node,
    update(camera, right, up) {
      dome.position.copy(camera.position);
      own.uFlown.value[0] = right;
      own.uFlown.value[1] = up;
    }
  };
};
