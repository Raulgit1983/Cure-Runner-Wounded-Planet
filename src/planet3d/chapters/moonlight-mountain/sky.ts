import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  Group,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type PerspectiveCamera,
  type Texture
} from 'three';
import type { Kit } from '../../contracts';
import { between, createRandom } from '../../core/random';
import type { MountainUniforms } from './mirror';

const DOME = 220;
/** The moon's square is this many moon radii wide on each side: room for its glow. */
const HALO = 3;

/**
 * The sky of the mountain: Mateo's slanted pencil strokes, blue over violet,
 * few stars, and the great moon that "shines to the beat".
 */
export interface MountainSky {
  readonly node: Group;
  /** Towards the moon, and its angular radius. */
  readonly moon: Vector3;
  moonSize: number;
  update(camera: PerspectiveCamera, travel: number, calm: boolean): void;
}

export const createMountainSky = ({ uniforms, disposer }: Kit, own: MountainUniforms, moonDrawing: Texture): MountainSky => {
  const node = new Group();
  const moon = new Vector3(0.84, -0.1, -0.54).normalize();
  const drift = { value: 0 };
  const lively = { value: 1 };

  const dome = new Mesh(
    disposer.add(new SphereGeometry(DOME, 32, 24)),
    disposer.add(
      new ShaderMaterial({
        name: 'mountain-sky',
        side: BackSide,
        depthTest: false,
        depthWrite: false,
        uniforms: { ...uniforms, uMoonAt: { value: moon }, uMoonBeat: own.uMoonBeat, uDrift: drift },
        vertexShader: `
          varying vec3 vDir;
          void main() { vDir = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
        // The small number beside dir.x: straight up and straight down have no angle around.
        fragmentShader: /* glsl */ `
          uniform vec3 uSkyTop; uniform vec3 uSkyMid; uniform vec3 uSkyLow; uniform vec3 uSkyGlow; uniform vec3 uCloud;
          uniform vec3 uMoonAt; uniform float uMoonBeat; uniform float uDrift; uniform float uProgress; uniform float uPlain;
          uniform sampler2D uPatina; uniform sampler2D uDetail;
          varying vec3 vDir;
          void main() {
            vec3 dir = normalize(vDir);
            float around = atan(dir.z, dir.x + 0.000001);
            float height = dir.y;
            float wash = texture2D(uPatina, vec2(around * 0.32 + uDrift, height * 1.7)).r;
            float broad = texture2D(uPatina, vec2(around * 0.75 - height * 0.5 + uDrift, height * 2.4 + around * 0.3)).g;
            float h = height + (wash - 0.5) * 0.18;
            vec3 colour = mix(uSkyLow, uSkyMid, smoothstep(-0.42, -0.02, h));
            colour = mix(colour, uSkyTop, smoothstep(0.02, 0.42, h));
            colour = mix(uSkyGlow, colour, smoothstep(-0.95, -0.30, h));
            // Fields of violet and blue, laid side by side as in his plate.
            float field = smoothstep(0.34, 0.70, broad);
            colour *= mix(vec3(0.86, 1.06, 1.05), vec3(1.16, 0.88, 1.10), field);
            colour = mix(colour, uCloud, smoothstep(0.62, 0.92, wash * 0.55 + broad * 0.5) * 0.22 * (1.0 - smoothstep(0.1, 0.5, abs(height))));
            float away = acos(clamp(dot(dir, uMoonAt), -1.0, 1.0));
            colour += uSkyGlow * (exp(-away * 5.0) * (0.24 + 0.09 * uMoonBeat) + exp(-away * 1.9) * 0.08);
            // Slanted strokes; around the moon they bend and follow its edge.
            vec2 paper = vec2(around * 1.5 + height * 0.9, height * 3.2 - around * 1.1);
            vec3 marks = texture2D(uDetail, paper).rgb;
            float strokes = marks.r;
            float fine = uPlain < 0.5 ? texture2D(uDetail, paper * 1.9 + 0.37).r : marks.g;
            colour *= 1.0 - strokes * 0.20 - fine * 0.10;
            colour += uSkyGlow * fine * 0.022;
            gl_FragColor = vec4(colour, 1.0);
          }`
      })
    )
  );
  dome.renderOrder = -10;

  const random = createRandom(1204);
  const count = 420;
  const positions = new Float32Array(count * 3);
  const traits = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const y = between(random, -0.35, 1);
    const theta = random() * Math.PI * 2;
    const flat = Math.sqrt(1 - y * y);
    positions.set([Math.cos(theta) * flat * DOME * 0.95, y * DOME * 0.95, Math.sin(theta) * flat * DOME * 0.95], i * 3);
    const drawn = i % 9 === 0 ? 1 : 0;
    traits.set([random() * 100, drawn ? between(random, 8, 13) : between(random, 1.6, 3.2), drawn], i * 3);
  }
  const starGeometry = disposer.add(new BufferGeometry());
  starGeometry.setAttribute('position', new BufferAttribute(positions, 3));
  starGeometry.setAttribute('aTraits', new BufferAttribute(traits, 3));
  const scale = { value: 1 };
  const stars = new Points(
    starGeometry,
    disposer.add(
      new ShaderMaterial({
        name: 'mountain-stars',
        // In the opaque queue on purpose: the sky is always painted first.
        depthTest: false,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uTime: uniforms.uTime, uStars: uniforms.uStars, uScale: scale, uLively: lively },
        vertexShader: /* glsl */ `
          uniform float uTime; uniform float uScale; uniform float uStars; uniform float uLively;
          attribute vec3 aTraits; varying float vPower; varying float vDrawn;
          void main() {
            float slow = 0.5 + 0.5 * sin(uTime * (0.6 + fract(aTraits.x) * 1.3) + aTraits.x);
            vPower = uStars * mix(1.0, 0.5 + 0.7 * slow, uLively) * smoothstep(-0.30, 0.05, normalize(position).y);
            vDrawn = aTraits.z;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = aTraits.y * uScale;
          }`,
        fragmentShader: /* glsl */ `
          varying float vPower; varying float vDrawn;
          void main() {
            vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
            float dot_ = 1.0 - smoothstep(0.25, 1.0, length(p));
            float cross_ = (1.0 - smoothstep(0.0, 0.20, p.x * p.y * 3.2 + (p.x + p.y) * 0.14 - 0.02)) * (1.0 - smoothstep(0.4, 1.0, max(p.x, p.y)));
            gl_FragColor = vec4(vec3(0.94, 0.98, 1.0) * mix(dot_ * 0.8, cross_ * 1.2, vDrawn) * vPower, 1.0);
          }`
      })
    )
  );
  stars.renderOrder = -9;
  stars.onBeforeRender = (renderer) => {
    const target = renderer.getRenderTarget();
    scale.value = (target ? target.height : renderer.domElement.height) / 844;
  };

  const disc = new Mesh(
    disposer.add(new PlaneGeometry(2, 2)),
    disposer.add(
      new ShaderMaterial({
        name: 'mountain-moon',
        depthTest: false,
        depthWrite: false,
        // Its own colour covers, its glow only adds: both in one picture.
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        uniforms: {
          uMap: { value: moonDrawing }, uMoon: uniforms.uMoon, uSkyGlow: uniforms.uSkyGlow, uDetail: uniforms.uDetail,
          uProgress: uniforms.uProgress, uMoonBeat: own.uMoonBeat
        },
        vertexShader: `varying vec2 vAt; void main() { vAt = position.xy * ${HALO.toFixed(1)}; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap; uniform sampler2D uDetail; uniform vec3 uMoon; uniform vec3 uSkyGlow; uniform float uProgress; uniform float uMoonBeat;
          varying vec2 vAt;
          void main() {
            float r = length(vAt);
            vec4 map = texture2D(uMap, vAt * 0.5 + 0.5);
            float grain = texture2D(uDetail, vAt * 0.55).r;
            float inside = map.a * (1.0 - smoothstep(0.985, 1.0, r));
            vec3 face = map.rgb * uMoon * (0.82 + 0.12 * uProgress + 0.24 * uMoonBeat) * (1.0 - grain * 0.07);
            // The line around it, drawn twice, as on his sheet; the second one opens with the beat.
            float side = smoothstep(0.30, 0.62, abs(vAt.x) / max(r, 0.001));
            float outer = 1.050 + 0.105 * uMoonBeat + 0.02 * vAt.y;
            float line = 1.0 - smoothstep(0.005, 0.013, abs(r - 0.985));
            float second = (1.0 - smoothstep(0.004, 0.013 + 0.010 * uMoonBeat, abs(r - outer))) * side * (0.55 + 0.45 * grain);
            face = mix(face, vec3(0.09, 0.11, 0.20), line * 0.85);
            float out_ = max(r - 1.0, 0.0);
            float glow = (exp(-out_ * 7.0) * (0.30 + 0.52 * uMoonBeat) + exp(-out_ * 2.0) * (0.15 + 0.17 * uMoonBeat)) * (1.0 - smoothstep(1.7, ${HALO.toFixed(1)}, r));
            vec3 halo = mix(uSkyGlow, uMoon, 0.6) * glow * (1.0 - inside);
            halo += uMoon * second * (0.26 + 0.74 * uMoonBeat);
            gl_FragColor = vec4(face * inside + halo, clamp(inside, 0.0, 1.0));
          }`
      })
    )
  );
  disc.renderOrder = -7;
  node.add(dome, stars, disc);
  for (const child of node.children) child.frustumCulled = false;

  let moonSize = 0.18;
  return {
    node,
    moon,
    get moonSize() {
      return moonSize;
    },
    set moonSize(value) {
      moonSize = value;
    },
    update(camera, travel, calm) {
      drift.value = travel * (calm ? 0.004 : 0.009);
      lively.value = calm ? 0 : 1;
      node.position.copy(camera.position);
      const distance = DOME * 0.9;
      disc.position.copy(moon).multiplyScalar(distance);
      disc.quaternion.copy(camera.quaternion);
      disc.scale.setScalar(Math.tan(moonSize) * distance * HALO);
    }
  };
};
