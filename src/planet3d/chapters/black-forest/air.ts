import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, Points, ShaderMaterial, Vector3 } from 'three';
import { between, createRandom } from '../../core/random';
import type { Disposer } from '../../render/disposer';
import type { WorldUniforms } from '../../render/worldUniforms';
import { BREATH_SECONDS, LONG_YAWN } from './yawns';

/**
 * What floats: fireflies among the trees, the small embers of a yawn, and the
 * many of the last one, which climb and stay in the sky as stars. All of them
 * fly by themselves in the shader; nothing is written per frame but a few numbers.
 */
export interface ForestAir {
  readonly node: Group;
  /** Place of the mouth that breathes out, in the world. */
  readonly mouth: Vector3;
  /** Seconds since it breathed out, or -1. */
  breath: number;
  update(time: number, travel: number, finale: number, calm: boolean, share: number, away: number): void;
}

const FIREFLIES = 70;
const EMBERS = 26;
const RISING = 150;

const pointFragment = /* glsl */ `
  varying float vPower; varying vec3 vTone;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float light = (1.0 - smoothstep(0.20, 0.34, r)) + exp(-r * r * 6.0) * 0.55 * (1.0 - smoothstep(0.7, 1.0, r));
    gl_FragColor = vec4(vTone * light * vPower, 1.0);
  }`;

export const createForestAir = (uniforms: WorldUniforms, disposer: Disposer): ForestAir => {
  const node = new Group();
  const random = createRandom(71);
  const own = {
    uPointScale: { value: 1 }, uMouth: { value: new Vector3() }, uBreath: { value: -1 }, uFinale: { value: -1 }, uCalm: { value: 0 },
    uTravel: { value: 0 }, uAway: { value: 0 }
  };
  const shared = { uTime: uniforms.uTime, uPulse: uniforms.uPulse, uProgress: uniforms.uProgress, ...own };

  const cloud = (name: string, count: number, seed: () => readonly [number, number, number, number], place: () => readonly [number, number, number], vertexShader: string) => {
    const seeds = new Float32Array(count * 4);
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      seeds.set(seed(), i * 4);
      positions.set(place(), i * 3);
    }
    const geometry = disposer.add(new BufferGeometry());
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('aSeed', new BufferAttribute(seeds, 4));
    const points = new Points(
      geometry,
      disposer.add(
        new ShaderMaterial({ name, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: shared, vertexShader, fragmentShader: pointFragment })
      )
    );
    points.frustumCulled = false;
    points.renderOrder = 4;
    points.onBeforeRender = (renderer, _scene, camera) => {
      const target = renderer.getRenderTarget();
      own.uPointScale.value = (target ? target.height : renderer.domElement.height) * camera.projectionMatrix.elements[5] * 0.5;
    };
    node.add(points);
    return points;
  };
  const four = () => [random(), random(), random(), random()] as const;
  // `draw`: a point in the plane of the camera is never seen, but it may not divide by zero.
  const head = /* glsl */ `
    uniform float uTime; uniform float uPulse; uniform float uProgress; uniform float uPointScale; uniform vec3 uMouth; uniform float uBreath; uniform float uFinale; uniform float uCalm; uniform float uTravel; uniform float uAway;
    attribute vec4 aSeed; varying float vPower; varying vec3 vTone;
    void draw(vec3 at, float size) {
      vec4 view = viewMatrix * vec4(at, 1.0);
      gl_Position = projectionMatrix * view;
      gl_PointSize = clamp(size * uPointScale / max(-view.z, 0.01), 0.0, 60.0);
    }`;

  // They stay in the air while the ground goes by, and are met again.
  // A sine may fall a hair under -1 on a phone, so `swell` is multiplied out, never `pow`.
  const fireflies = cloud(
    'forest-fireflies', FIREFLIES, four,
    () => [between(random, -7, 13), between(random, 0.5, 4.6), between(random, -9, -2.2)],
    /* glsl */ `
      ${head}
      void main() {
        float x = mod(position.x + 7.0 - uTravel * 3.4, 20.0) - 7.0;
        vec3 at = vec3(x, 10.0 + position.y - x * x * 0.045, position.z);
        at += vec3(sin(uTime * 0.5 + aSeed.x * 6.3), cos(uTime * 0.7 + aSeed.y * 6.3), sin(uTime * 0.4 + aSeed.z * 6.3)) * 0.42 * (1.0 - 0.7 * uCalm);
        float swell = 0.5 + 0.5 * sin(uTime * (0.8 + aSeed.w) + aSeed.x * 40.0);
        float breathe = mix(swell * swell * swell, 0.5, uCalm);
        vPower = breathe * step(aSeed.y, 0.30 + 0.70 * uProgress) * smoothstep(-7.0, -5.0, x) * (1.0 - smoothstep(10.0, 13.0, x)) * (1.0 - uAway) * 0.75;
        vTone = vec3(0.50, 1.0, 0.80);
        draw(at, 0.16 + 0.10 * aSeed.z);
      }`
  );

  const breath = cloud(
    'forest-breath', EMBERS, four, () => [0, 0, 0],
    /* glsl */ `
      ${head}
      void main() {
        float age = uBreath - aSeed.x * 0.55;
        float life = clamp(age / ${(BREATH_SECONDS - 0.6).toFixed(2)}, 0.0, 1.0);
        vec3 out_ = normalize(vec3(cameraPosition.x - uMouth.x, 0.0, cameraPosition.z - uMouth.z));
        vec3 side = vec3(-out_.z, 0.0, out_.x);
        float slow = 1.0 - exp(-age * 1.5);
        vec3 at = uMouth + side * (aSeed.y - 0.5) * (0.7 + slow * 1.7) + out_ * slow * (0.5 + aSeed.z * 1.1) + vec3(0.0, (aSeed.w - 0.5) * 0.6 + age * (0.5 + aSeed.y * 0.55), 0.0);
        at.x += sin(age * 3.0 + aSeed.x * 20.0) * 0.12;
        vPower = step(0.0, uBreath) * step(0.0, age) * (1.0 - life) * smoothstep(0.0, 0.1, life) * 1.1;
        vTone = mix(vec3(1.2, 0.72, 0.30), vec3(1.0, 0.30, 0.08), life);
        draw(at, (0.10 + 0.09 * aSeed.z) * (1.0 - 0.6 * life));
      }`
  );

  // `position` is where each one will hang in the sky, as a direction.
  // Reduced motion: they do not fly, they appear where they belong.
  const rising = cloud(
    'forest-rising', RISING, four,
    () => {
      // Spread over the part of the sky the last shot looks at.
      const turn = Math.atan2(-0.44, 0.9) + between(random, -0.62, 0.62);
      const up = between(random, 0.1, 0.62) ** 1.1 + 0.02;
      return [Math.cos(turn) * Math.sqrt(1 - up * up), up, Math.sin(turn) * Math.sqrt(1 - up * up)];
    },
    /* glsl */ `
      ${head}
      void main() {
        float born = ${(LONG_YAWN.open - 0.25).toFixed(2)} + aSeed.x * 2.1;
        float age = uFinale - born;
        float t = clamp(age / (2.0 + aSeed.y * 1.5), 0.0, 1.0);
        float eased = t * t * (3.0 - 2.0 * t);
        vec3 home = cameraPosition + position * 90.0;
        vec3 via = uMouth + vec3((aSeed.z - 0.5) * 5.0, 5.0 + aSeed.w * 5.0, (aSeed.y - 0.5) * 3.0);
        vec3 path = mix(mix(uMouth, via, eased), mix(via, home, eased), eased);
        path.x += sin(age * 2.2 + aSeed.z * 20.0) * 0.4 * (1.0 - eased);
        vec3 at = mix(path, home, uCalm);
        float shown = step(0.0, uFinale) * mix(smoothstep(0.0, 0.25, age), smoothstep(0.0, 1.4, age), uCalm);
        float twinkle = mix(0.72 + 0.28 * sin(uTime * (0.7 + aSeed.x) + aSeed.y * 30.0), 0.85, uCalm);
        vPower = shown * mix(1.15, twinkle, eased);
        vTone = mix(vec3(1.25, 0.55, 0.16), vec3(1.15, 0.90, 0.62), max(eased, uCalm));
        float far = distance(cameraPosition, at);
        draw(at, mix(0.24 + 0.1 * aSeed.w, far * (0.0055 + 0.0075 * aSeed.w * aSeed.w), max(eased, uCalm)));
      }`
  );

  return {
    node,
    mouth: own.uMouth.value,
    get breath() {
      return own.uBreath.value;
    },
    set breath(value) {
      own.uBreath.value = value;
    },
    update(_time, travel, finale, calm, share, away) {
      own.uTravel.value = travel % (Math.PI * 200);
      own.uFinale.value = finale;
      own.uCalm.value = calm ? 1 : 0;
      own.uAway.value = away;
      fireflies.geometry.setDrawRange(0, Math.round(FIREFLIES * share));
      fireflies.visible = away < 0.98 && share > 0;
      breath.visible = own.uBreath.value >= 0;
      rising.visible = finale > LONG_YAWN.from;
    }
  };
};
