import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Group, Mesh, Points, ShaderMaterial, SphereGeometry, Vector3, type PerspectiveCamera } from 'three';
import { between, createRandom } from '../../core/random';
import type { Disposer } from '../../render/disposer';
import type { WorldUniforms } from '../../render/worldUniforms';

export const DOME = 220;
/** Behind the right shoulder of the world in the last shot, tall or wide: where the dark gathers. */
export const DARK_POINT = new Vector3(0.98, 0.01, -0.18).normalize();

export interface ForestSky {
  readonly node: Group;
  /** 0..1: the horizon goes dark at one point. */
  dark: number;
  /** 0..1: how far out the camera is; the far trees stay behind. */
  away: number;
  update(camera: PerspectiveCamera, travel: number, calm: boolean): void;
}

/**
 * No moon here: Mateo's forest has a deep blue scribbled night and nothing
 * else. Behind the trees we meet stand others, far away, only as shapes, and
 * now and then a pair of eyes opens in them.
 */
export const createForestSky = (uniforms: WorldUniforms, disposer: Disposer): ForestSky => {
  const node = new Group();
  const own = { uDark: { value: 0 }, uDarkDir: { value: DARK_POINT }, uAway: { value: 0 }, uTravel: { value: 0 }, uTwinkle: { value: 1 } };
  const dome = new Mesh(
    disposer.add(new SphereGeometry(DOME, 32, 24)),
    // In the shader, from top to bottom:
    // - Height of a far row of round trees over the horizon.
    // - The night is scribbled in, thick, in every direction, as he did it.
    // - The warm light of the embers lies low, and under it the night is deep again.
    // - Two rows of the forest that goes on. They pass by slowly.
    // - A pair of eyes in some of them, opening slowly with the light:
    //   two arcs that meet in a point, with a pupil.
    // - One place on the horizon where the light goes out, drawn round and round.
    //   All through the run it has no size, and two equal edges have no ramp: hence the floor.
    // The tiny offsets keep `atan` off (0, 0), straight up and at that place.
    disposer.add(
      new ShaderMaterial({
        name: 'forest-sky',
        side: BackSide,
        depthWrite: false,
        depthTest: false,
        uniforms: { ...uniforms, ...own },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() { vDir = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uSkyTop; uniform vec3 uSkyMid; uniform vec3 uSkyLow; uniform vec3 uSkyGlow; uniform vec3 uCloud;
          uniform sampler2D uPatina; uniform sampler2D uDetail;
          uniform float uTime; uniform float uDark; uniform vec3 uDarkDir; uniform float uAway; uniform float uTravel; uniform float uTwinkle; uniform float uProgress; uniform float uPlain;
          varying vec3 vDir;
          float hash(float n) { return fract(sin(n * 91.7) * 4375.5); }
          float crowns(float at, float seed) {
            float top = 0.0;
            for (int i = -1; i <= 1; i++) {
              float cell = floor(at) + float(i);
              float x = (at - cell - 0.5 + 0.3 * (hash(cell * 3.1 + seed) - 0.5)) / (0.66 + 0.3 * hash(cell * 2.3 + seed));
              top = max(top, (0.42 + 0.58 * hash(cell + seed)) * sqrt(max(0.0, 1.0 - x * x)));
            }
            return 0.10 + top * (0.94 + 0.06 * abs(sin(at * 9.0 + seed)));
          }
          void main() {
            vec3 dir = normalize(vDir);
            float around = atan(dir.z, dir.x + 0.000001);
            float height = dir.y;
            vec2 drift = vec2(uTime * 0.0012 + uTravel * 0.02, 0.0);
            float wash = texture2D(uPatina, vec2(around * 0.32, height * 2.1) + drift).r;
            float wisps = texture2D(uPatina, vec2(around * 0.8 + wash * 0.1, height * 5.0) + drift * 2.0).g;
            float h = height + (wash - 0.5) * 0.18;
            vec3 colour = mix(uSkyLow, uSkyMid, smoothstep(-0.34, -0.04, h));
            colour = mix(colour, uSkyTop, smoothstep(-0.06, 0.30, h));
            colour = mix(colour, uSkyTop, 0.85 * (1.0 - smoothstep(-0.50, -0.24, h)));
            float dawn = (h + 0.31) / 0.10;
            colour = mix(colour, uSkyGlow, 0.42 * exp(-dawn * dawn));
            colour = mix(colour, uCloud, smoothstep(0.52, 0.86, wisps * 0.62 + wash * 0.42) * (1.0 - smoothstep(0.0, 0.36, abs(height + 0.12))) * 0.34);
            vec3 marks = texture2D(uDetail, vec2(around * 2.1 + height * 0.9, height * 3.0)).rgb;
            float scribble = marks.r;
            float other = uPlain < 0.5 ? texture2D(uDetail, vec2(around * 1.5, height * 4.4 - around * 0.8)).g : marks.g;
            colour *= 1.16 - scribble * 0.42 - other * 0.24;

            for (int row = 0; row < 2; row++) {
              float near = float(row);
              float at = around * mix(12.0, 8.0, near) + uTravel * mix(0.22, 0.42, near);
              float foot = mix(-0.27, -0.37, near);
              float top = foot + mix(0.17, 0.25, near) * crowns(at, 3.0 + near * 9.0) + (wash - 0.5) * 0.02;
              float inside = (1.0 - smoothstep(-0.006, 0.006, height - top)) * (1.0 - uAway);
              if (inside <= 0.0) continue;
              vec3 shape = mix(uSkyLow, uSkyTop, mix(0.45, 0.80, near)) * mix(0.92, 0.66, near) * (1.12 - scribble * 0.42);
              shape *= 1.0 + 0.45 * smoothstep(-0.03, 0.0, height - top) * other;
              colour = mix(colour, shape, inside);
              float cell = floor(at); float who = hash(cell * 1.7 + near * 5.0);
              vec2 seat = vec2((fract(at) - 0.5) / mix(12.0, 8.0, near), height - (foot + mix(0.09, 0.13, near) * (0.5 + 0.8 * hash(cell + 3.0 + near * 9.0))));
              seat.x = abs(seat.x) - 0.0125;
              float awake = smoothstep(who, who + 0.25, uProgress * 1.35 + 0.18);
              float beat = fract(uTime * 0.11 * uTwinkle + who * 7.0);
              float lids = awake * (1.0 - smoothstep(0.0, 0.01, beat) * (1.0 - smoothstep(0.018, 0.035, beat)));
              float wide = seat.x / 0.0100;
              float almond = abs(seat.y) / max(0.0010, 0.0062 * lids * max(0.0, 1.0 - wide * wide));
              float pupil = smoothstep(0.0022, 0.0030, length(seat));
              vec3 eyeshine = (uSkyGlow * 0.25 + vec3(0.30, 0.46, 0.34)) * (0.12 + 0.88 * pupil);
              colour = mix(colour, eyeshine, inside * (1.0 - smoothstep(0.8, 1.1, almond)) * step(abs(wide), 1.0) * step(0.08, lids) * step(0.62, who));
            }

            float away = acos(clamp(dot(dir, uDarkDir), -1.0, 1.0));
            float swirl = 0.035 * sin(atan(dir.y - uDarkDir.y, dir.z - uDarkDir.z + 0.000001) * 3.0 + away * 40.0) + (scribble - 0.4) * 0.09;
            float reach = max(0.30 * uDark, 0.0001);
            colour = mix(colour, vec3(0.004, 0.006, 0.014), (1.0 - smoothstep(reach * 0.30, reach, away + swirl)) * smoothstep(0.0, 0.25, uDark) * 0.94);
            gl_FragColor = vec4(colour, 1.0);
          }`
      })
    )
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;

  const random = createRandom(4);
  const count = 380;
  const positions = new Float32Array(count * 3);
  const traits = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const y = between(random, -0.2, 1);
    const theta = random() * Math.PI * 2;
    const flat = Math.sqrt(1 - y * y);
    positions.set([Math.cos(theta) * flat * DOME * 0.95, y * DOME * 0.95, Math.sin(theta) * flat * DOME * 0.95], i * 3);
    const sparkle = i % 13 === 0 ? 1 : 0;
    traits.set([random() * 100, sparkle ? between(random, 6, 10) : between(random, 1.5, 3), sparkle], i * 3);
  }
  const geometry = disposer.add(new BufferGeometry());
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('aTraits', new BufferAttribute(traits, 3));
  const scale = { value: 1 };
  const stars = new Points(
    geometry,
    disposer.add(
      new ShaderMaterial({
        name: 'forest-stars',
        transparent: false,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uTime: uniforms.uTime, uStars: uniforms.uStars, uScale: scale, ...own },
        vertexShader: /* glsl */ `
          uniform float uTime; uniform float uScale; uniform float uStars; uniform float uTwinkle; uniform float uDark; uniform vec3 uDarkDir;
          attribute vec3 aTraits; varying float vPower; varying float vSparkle;
          void main() {
            vec3 dir = normalize(position);
            float beat = 0.5 + 0.5 * sin(uTime * (0.6 + fract(aTraits.x) * 1.4) + aTraits.x);
            vPower = uStars * mix(1.0, 0.45 + 0.75 * beat, uTwinkle) * smoothstep(-0.12, 0.10, dir.y);
            vPower *= 1.0 - uDark * (1.0 - smoothstep(0.16, 0.32, acos(clamp(dot(dir, uDarkDir), -1.0, 1.0))));
            vSparkle = aTraits.z;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = aTraits.y * uScale;
          }`,
        fragmentShader: /* glsl */ `
          varying float vPower; varying float vSparkle;
          void main() {
            vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
            float dot_ = 1.0 - smoothstep(0.25, 1.0, length(p));
            float cross_ = (1.0 - smoothstep(0.0, 0.20, p.x * p.y * 3.2 + (p.x + p.y) * 0.14 - 0.02)) * (1.0 - smoothstep(0.4, 1.0, max(p.x, p.y)));
            gl_FragColor = vec4(vec3(0.86, 0.96, 1.0) * mix(dot_ * 0.85, cross_ * 1.25, vSparkle) * vPower, 1.0);
          }`
      })
    )
  );
  stars.renderOrder = -9;
  stars.frustumCulled = false;
  stars.onBeforeRender = (renderer) => {
    const target = renderer.getRenderTarget();
    scale.value = (target ? target.height : renderer.domElement.height) / 844;
  };
  node.add(dome, stars);

  return {
    node,
    get dark() {
      return own.uDark.value;
    },
    set dark(value) {
      own.uDark.value = value;
    },
    get away() {
      return own.uAway.value;
    },
    set away(value) {
      own.uAway.value = value;
    },
    update(camera, travel, calm) {
      node.position.copy(camera.position);
      own.uTravel.value = travel * (calm ? 0.5 : 1);
      own.uTwinkle.value = calm ? 0 : 1;
    }
  };
};
