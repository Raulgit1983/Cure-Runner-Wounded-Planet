import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  Group,
  Mesh,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  SphereGeometry,
  SrcAlphaFactor,
  Vector3,
  type PerspectiveCamera,
  type Texture
} from 'three';
import { between, createRandom } from '../core/random';
import type { Disposer } from '../render/disposer';
import type { WorldUniforms } from '../render/worldUniforms';

const DOME = 220;

/** The moon hangs ahead and above the horizon; the rim light comes from it. */
export const MOON_DIRECTION = new Vector3(0.9, 0.02, -0.44).normalize();

export interface Sky {
  readonly node: Group;
  /** Angular radius of the moon, in radians. */
  moonSize: number;
  /** 0..1: up and out over the planet's shoulder, as on the cover. */
  moonRise: number;
  /** World-space direction of the moon. */
  readonly moonDirection: Vector3;
  update(time: number, camera: PerspectiveCamera, reducedMotion: boolean, travel: number): void;
}

export const createSky = (
  uniforms: WorldUniforms,
  moonTexture: Texture,
  disposer: Disposer
): Sky => {
  const node = new Group();
  const random = createRandom(88);
  const cloudTravel = { value: 0 };

  const dome = new Mesh(
    disposer.add(new SphereGeometry(DOME, 32, 24)),
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-sky',
        side: BackSide,
        depthWrite: false,
        depthTest: false,
        uniforms: { ...uniforms, uMoonDir: { value: MOON_DIRECTION }, uCloudTravel: cloudTravel },
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = position;
            gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
          }`,
        // Straight up and straight down have no compass angle: the hair on x keeps atan defined.
        fragmentShader: /* glsl */ `
          uniform vec3 uSkyTop; uniform vec3 uSkyMid; uniform vec3 uSkyLow; uniform vec3 uSkyGlow;
          uniform vec3 uCloud; uniform vec3 uMoonDir;
          uniform sampler2D uPatina; uniform sampler2D uDetail;
          uniform float uTime; uniform float uCloudTravel; uniform float uPlain;
          varying vec3 vDir;
          void main() {
            vec3 dir = normalize(vDir);
            float around = atan(dir.z, dir.x + 0.000001);
            float height = dir.y;
            // Long soft washes, like the horizontal pencil sky of the cover.
            vec2 drift = vec2(uTime * 0.0016 + uCloudTravel, 0.0);
            float wash = texture2D(uPatina, vec2(around * 0.32, height * 2.3) + drift).r;
            float wisps = texture2D(uPatina, vec2(around * 0.8 + wash * 0.10, height * 6.0) + drift * 2.0).g;
            float h = height + (wash - 0.5) * 0.16;
            vec3 colour = mix(uSkyLow, uSkyMid, smoothstep(-0.36, 0.02, h));
            colour = mix(colour, uSkyTop, smoothstep(-0.02, 0.34, h));
            colour = mix(uSkyGlow, colour, smoothstep(-0.72, -0.22, h));
            float cloud = smoothstep(0.50, 0.86, wisps * 0.62 + wash * 0.42);
            cloud *= 1.0 - smoothstep(0.02, 0.42, abs(height + 0.06));
            colour = mix(colour, uCloud, cloud * 0.40);
            float moon = dot(dir, uMoonDir);
            colour += uSkyGlow * (pow(max(moon, 0.0), 26.0) * 0.26 + pow(max(moon, 0.0), 5.0) * 0.07);
            // Pencil laid across the sky, in screen-stable sky coordinates.
            vec3 marks = texture2D(uDetail, vec2(around * 1.7, height * 3.4)).rgb;
            float strokes = marks.r;
            float cross_ = uPlain < 0.5 ? texture2D(uDetail, vec2(around * 2.3, height * 4.1)).g : marks.g;
            colour *= 1.0 - strokes * 0.15 - cross_ * 0.07;
            gl_FragColor = vec4(colour, 1.0);
          }
        `
      })
    )
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;

  // Stars: most are pencil dots, a few are drawn four-point sparkles.
  const starCount = 620;
  const positions = new Float32Array(starCount * 3);
  const traits = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i += 1) {
    const y = between(random, -0.45, 1);
    const theta = random() * Math.PI * 2;
    const flat = Math.sqrt(1 - y * y);
    positions.set([Math.cos(theta) * flat * DOME * 0.95, y * DOME * 0.95, Math.sin(theta) * flat * DOME * 0.95], i * 3);
    const sparkle = i % 11 === 0 ? 1 : 0;
    traits.set([random() * 100, sparkle ? between(random, 7, 12) : between(random, 1.6, 3.4), sparkle], i * 3);
  }
  const starGeometry = disposer.add(new BufferGeometry());
  starGeometry.setAttribute('position', new BufferAttribute(positions, 3));
  starGeometry.setAttribute('aTraits', new BufferAttribute(traits, 3));
  const starScale = { value: 1 };
  const twinkle = { value: 1 };
  const stars = new Points(
    starGeometry,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-stars',
        // Blended, but in the opaque queue: the sky is always painted first.
        transparent: false,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uTime: uniforms.uTime, uStars: uniforms.uStars, uScale: starScale, uTwinkle: twinkle },
        vertexShader: /* glsl */ `
          uniform float uTime; uniform float uScale; uniform float uStars; uniform float uTwinkle;
          attribute vec3 aTraits;
          varying float vPower; varying float vSparkle;
          void main() {
            float beat = 0.5 + 0.5 * sin(uTime * (0.7 + fract(aTraits.x) * 1.6) + aTraits.x);
            float height = normalize(position).y;
            vPower = uStars * mix(1.0, 0.45 + 0.75 * beat, uTwinkle) * smoothstep(-0.34, 0.0, height);
            vSparkle = aTraits.z;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = aTraits.y * uScale;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vPower; varying float vSparkle;
          void main() {
            vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
            float dot_ = 1.0 - smoothstep(0.25, 1.0, length(p));
            float cross_ = (1.0 - smoothstep(0.0, 0.20, p.x * p.y * 3.2 + (p.x + p.y) * 0.14 - 0.02)) * (1.0 - smoothstep(0.4, 1.0, max(p.x, p.y)));
            float shape = mix(dot_ * 0.85, cross_ * 1.25, vSparkle);
            gl_FragColor = vec4(vec3(1.0, 0.95, 0.86) * shape * vPower, 1.0);
          }
        `
      })
    )
  );
  stars.renderOrder = -9;
  stars.frustumCulled = false;
  stars.onBeforeRender = (renderer) => {
    const target = renderer.getRenderTarget();
    starScale.value = (target ? target.height : renderer.domElement.height) / 844;
  };

  const quad = disposer.add(new PlaneGeometry(2, 2));
  const halo = new Mesh(
    quad,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-moon-halo',
        transparent: false,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uMoon: uniforms.uMoon, uSkyGlow: uniforms.uSkyGlow },
        vertexShader: `varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform vec3 uMoon; uniform vec3 uSkyGlow; varying vec2 vUv;
          void main() {
            // The quad is 2.6 moon radii wide.
            float r = length(vUv) * 2.6;
            float out_ = max(r - 0.96, 0.0);
            float ring = exp(-out_ * 9.0) * 0.72 + exp(-out_ * 2.6) * 0.30;
            ring *= 1.0 - smoothstep(1.5, 2.6, r);
            gl_FragColor = vec4(mix(uSkyGlow, uMoon, 0.65) * ring, 1.0);
          }`
      })
    )
  );
  halo.renderOrder = -8;
  const moon = new Mesh(
    quad,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-moon',
        transparent: false,
        blending: CustomBlending,
        blendSrc: SrcAlphaFactor,
        blendDst: OneMinusSrcAlphaFactor,
        depthWrite: false,
        uniforms: { uMap: { value: moonTexture }, uMoon: uniforms.uMoon, uProgress: uniforms.uProgress },
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        // An alpha outside 0..1 would multiply the sky behind it.
        fragmentShader: `
          uniform sampler2D uMap; uniform vec3 uMoon; uniform float uProgress; varying vec2 vUv;
          void main() {
            vec4 map = texture2D(uMap, vUv);
            gl_FragColor = vec4(map.rgb * uMoon * (1.12 + 0.2 * uProgress), clamp(map.a, 0.0, 1.0));
          }`
      })
    )
  );
  moon.renderOrder = -7;

  // One shooting star at a time: a short tapered streak.
  const streakUniforms = { uLife: { value: 0 }, uStars: uniforms.uStars };
  const streak = new Mesh(
    disposer.add(new PlaneGeometry(1, 1)),
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-shooting-star',
        transparent: false,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: streakUniforms,
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        // Multisampling reads vUv outside the triangle, so x can be below zero.
        fragmentShader: `
          uniform float uLife; uniform float uStars; varying vec2 vUv;
          void main() {
            float reach = max(vUv.x, 0.0);
            float off = (vUv.y - 0.5) * 2.0 / (0.06 + reach * 0.42);
            float across = exp(-off * off * 3.0);
            float along = pow(max(vUv.x, 0.0), 2.2) * (1.0 - smoothstep(0.97, 1.0, vUv.x));
            float life = sin(uLife * 3.14159);
            gl_FragColor = vec4(vec3(1.0, 0.95, 0.82) * across * along * life * (0.4 + uStars) * 1.1, 1.0);
          }`
      })
    )
  );
  streak.renderOrder = -6;
  streak.visible = false;

  node.add(dome, stars, halo, moon, streak);

  const discs = [moon, halo] as const;
  const direction = new Vector3();
  const right = new Vector3();
  const up = new Vector3();
  const xAxis = new Vector3();
  const yAxis = new Vector3();
  const zAxis = new Vector3();
  let moonSize = 0.16;
  let moonRise = 0;

  return {
    node,
    moonDirection: MOON_DIRECTION,
    get moonRise() {
      return moonRise;
    },
    set moonRise(value) {
      moonRise = value;
    },
    get moonSize() {
      return moonSize;
    },
    set moonSize(value) {
      moonSize = value;
    },
    update(time, camera, reducedMotion, travel) {
      // Clouds follow the run from very far away.
      cloudTravel.value = travel * (reducedMotion ? 0.012 : 0.026);
      twinkle.value = reducedMotion ? 0 : 1;
      node.position.copy(camera.position);
      const distance = DOME * 0.9;
      const radius = Math.tan(moonSize) * distance;
      for (const mesh of discs) {
        // Measured in moon radii, so every screen shows the same share of it.
        right.setFromMatrixColumn(camera.matrixWorld, 0);
        mesh.position
          .copy(MOON_DIRECTION)
          .multiplyScalar(distance)
          .addScaledVector(right, -radius * 0.16 * moonRise);
        mesh.position.y += radius * 0.5 * moonRise;
        mesh.quaternion.copy(camera.quaternion);
        mesh.scale.setScalar(mesh === halo ? radius * 2.6 : radius);
      }

      // Every eleven seconds, a different place and slope each time.
      const cycle = 11;
      const turn = Math.floor(time / cycle);
      const life = (time - turn * cycle - 6) / 0.9;
      streak.visible = !reducedMotion && life > 0 && life < 1;
      if (streak.visible) {
        const seed = createRandom(turn * 7919 + 5);
        camera.getWorldDirection(direction);
        right.setFromMatrixColumn(camera.matrixWorld, 0);
        up.setFromMatrixColumn(camera.matrixWorld, 1);
        const slope = between(seed, 0.25, 0.7) * (seed() < 0.5 ? 1 : -1);
        const travel = life * 0.34 - 0.17;
        const x = between(seed, -0.14, 0.14) + travel * Math.sign(slope);
        const y = between(seed, 0.26, 0.4) - Math.abs(travel) * 0.2 - travel * 0.45;
        streak.position
          .copy(direction)
          .addScaledVector(right, x)
          .addScaledVector(up, y)
          .multiplyScalar(DOME * 0.8);
        xAxis.copy(right).multiplyScalar(Math.sign(slope)).addScaledVector(up, -0.45).normalize();
        zAxis.copy(direction).negate();
        yAxis.crossVectors(zAxis, xAxis).normalize();
        streak.matrix.makeBasis(xAxis, yAxis, zAxis);
        streak.quaternion.setFromRotationMatrix(streak.matrix);
        streak.scale.set(26, 1.7, 1);
        streakUniforms.uLife.value = life;
      }
    }
  };
};
