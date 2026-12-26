import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  Mesh,
  NormalBlending,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type PerspectiveCamera,
  type WebGLRenderer
} from 'three';
import { planetPalette, PLANET_RADIUS } from '../content/worldConfig';
import { between, clamp01, createRandom } from '../core/random';
import type { Disposer } from '../render/disposer';
import type { WorldUniforms } from '../render/worldUniforms';
import type { World } from '../contracts';

/** Everything that lasts less than a second. Three draw calls and a bubble. */
export interface Effects {
  /** Joins the world. The comets turn with the planet, the rest does not. */
  readonly node: Group;
  /** Drawn stars where a note was taken, behind the hero: his face stays clear. */
  sparkle(at: Vector3, strength: number): void;
  dust(height: number, power: number): void;
  stumble(height: number): void;
  /** The bubble gives way: green sparks all around the hero. */
  burst(at: Vector3): void;
  /** Light flies from the hero to a panel; `arrive` runs when it lands. */
  send(from: Vector3, direction: readonly number[], arrive: () => void): void;
  /** 0..1, eased. */
  shield: number;
  density: number;
  /** Reduced motion: fewer sparks and no rings. */
  calm: boolean;
  update(seconds: number, heroHeight: number): void;
  reset(): void;
}

const SPARKS = 200;
const PUFFS = 40;
const COMETS = 10;
const TAIL = 22;

const gold = new Color(1.12, 0.74, 0.26);
const pale = new Color(1.1, 1.0, 0.7);
const ringTone = new Color(0.85, 0.62, 0.28);
const mint = new Color(planetPalette.core).multiplyScalar(1.25);
const chalk = new Color('#d9dfcd');
const dustShade = new Color('#c3cdb9');
/** Splinters of the thorns he ran into. */
const splinter = new Color('#8a3a5e');

export const createEffects = (world: World, uniforms: WorldUniforms, disposer: Disposer): Effects => {
  const node = new Group();
  const random = createRandom(808);
  const pointScale = { value: 1 };
  const measure = (renderer: WebGLRenderer, _scene: unknown, camera: unknown) => {
    const target = renderer.getRenderTarget();
    const height = target ? target.height : renderer.domElement.height;
    pointScale.value = height * (camera as PerspectiveCamera).projectionMatrix.elements[5] * 0.5;
  };

  /**
   * Particles that fly by themselves in the shader; the CPU only writes births.
   * Those not born yet and those that are over stand outside the picture: a point
   * of size 0 is still drawn one pixel wide on some GPUs. The tiny step on x gives
   * the middle of a point a direction, which `atan` does not have there.
   */
  const createPool = (capacity: number, kind: 'spark' | 'puff') => {
    const geometry = disposer.add(new BufferGeometry());
    const attribute = (name: string, size: number) => {
      const made = new BufferAttribute(new Float32Array(capacity * size), size).setUsage(DynamicDrawUsage);
      geometry.setAttribute(name, made);
      return made;
    };
    const position = attribute('position', 3);
    const velocity = attribute('aVelocity', 3);
    const colour = attribute('aColour', 3);
    const life = attribute('aLife', 3);
    life.array.fill(-100);
    const spark = kind === 'spark';
    const points = new Points(
      geometry,
      disposer.add(
        new ShaderMaterial({
          name: `planet3d-${kind}`,
          transparent: true,
          depthWrite: false,
          blending: spark ? AdditiveBlending : NormalBlending,
          uniforms: { uTime: uniforms.uTime, uPointScale: pointScale, uDetail: uniforms.uDetail },
          vertexShader: /* glsl */ `
            uniform float uTime; uniform float uPointScale;
            attribute vec3 aVelocity; attribute vec3 aColour; attribute vec3 aLife;
            varying vec3 vColour; varying float vAge; varying float vRing;
            void main() {
              vRing = step(aLife.z, 0.0);
              float age = uTime - aLife.x;
              vAge = clamp(age / max(aLife.y, 0.001), 0.0, 1.0);
              vColour = aColour;
              float slow = (1.0 - exp(-age * 3.6)) / 3.6;
              vec3 p = position + aVelocity * slow + vec3(0.0, ${spark ? '-1.5' : '0.25'} * age * age, 0.0);
              vec4 view = viewMatrix * vec4(p, 1.0);
              gl_Position = projectionMatrix * view;
              float size = ${
                spark
                  ? 'abs(aLife.z) * mix(1.0 - vAge * vAge, 0.35 + 0.65 * sqrt(max(vAge, 0.0)), vRing)'
                  : 'aLife.z * (0.45 + 0.85 * sqrt(max(vAge, 0.0)))'
              };
              gl_PointSize = min(size * uPointScale / max(-view.z, 0.000001), 160.0);
              if (age < 0.0 || vAge >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; }
            }`,
          fragmentShader: spark
            ? /* glsl */ `
            varying vec3 vColour; varying float vAge; varying float vRing;
            void main() {
              vec2 p = (gl_PointCoord - 0.5) * 2.0;
              float r = length(p);
              if (vRing > 0.5) {
                // One loop of the pencil, opening and thinning out.
                float wobble = 0.03 * sin(atan(p.y, p.x + 0.000001) * 3.0 + 1.0);
                float line = 1.0 - smoothstep(0.0, max(0.10 - 0.06 * vAge, 0.0001), abs(r - 0.84 + wobble));
                gl_FragColor = vec4(vColour * line * (1.0 - vAge) * 0.8, 1.0);
                return;
              }
              // A drawn four-point star inside a soft dot.
              float star = 1.0 - smoothstep(0.0, 0.16, abs(p.x * p.y) * 6.0 + r * 0.16);
              float light = exp(-r * r * 9.0) + star * (1.0 - smoothstep(0.2, 1.0, r)) * 0.8;
              gl_FragColor = vec4(vColour * light * (1.0 - vAge), 1.0);
            }`
            : /* glsl */ `
            uniform sampler2D uDetail;
            varying vec3 vColour; varying float vAge; varying float vRing;
            void main() {
              vec2 p = (gl_PointCoord - 0.5) * 2.0;
              float theta = atan(p.y, p.x + 0.000001);
              // A little cloud of pencil dust: soft lobes, hatched, thin grey line.
              float r = length(p) + 0.075 * abs(sin(theta * 4.0 + vColour.r * 9.0)) + 0.03 * sin(theta * 2.0);
              float body = 1.0 - smoothstep(0.70, 0.90, r);
              float line = smoothstep(0.70, 0.76, r) * (1.0 - smoothstep(0.80, 0.88, r));
              float strokes = texture2D(uDetail, gl_PointCoord * 0.22 + vColour.gb).r;
              float fade = pow(max(1.0 - vAge, 0.0), 1.5);
              vec3 colour = vColour * (1.0 - strokes * 0.30);
              colour = mix(colour, vec3(0.20, 0.17, 0.19), line * 0.55);
              float alpha = clamp(body * fade * 0.72, 0.0, 1.0);
              if (alpha < 0.01) discard;
              gl_FragColor = vec4(colour, alpha);
            }`
        })
      )
    );
    points.frustumCulled = false;
    // Sparks belong behind the drawing of the hero (10), dust in front of it.
    points.renderOrder = spark ? 8 : 11;
    points.onBeforeRender = measure as typeof points.onBeforeRender;
    node.add(points);
    let next = 0;
    return {
      emit(at: Vector3, speed: Vector3, tone: Color, seconds: number, size: number, delay = 0) {
        position.setXYZ(next, at.x, at.y, at.z);
        velocity.setXYZ(next, speed.x, speed.y, speed.z);
        colour.setXYZ(next, tone.r, tone.g, tone.b);
        life.setXYZ(next, uniforms.uTime.value + delay, seconds, size);
        next = (next + 1) % capacity;
        for (const part of [position, velocity, colour, life]) part.needsUpdate = true;
      },
      clear() {
        life.array.fill(-100);
        life.needsUpdate = true;
      }
    };
  };
  const sparks = createPool(SPARKS, 'spark');
  const puffs = createPool(PUFFS, 'puff');

  // Comets: positions are written on the CPU because they follow the planet.
  interface Comet {
    age: number;
    seconds: number;
    from: Vector3;
    to: Vector3;
    fromRadius: number;
    arrive: () => void;
  }
  const comets: Comet[] = [];
  const cometGeometry = disposer.add(new BufferGeometry());
  const cometPosition = new BufferAttribute(new Float32Array(COMETS * TAIL * 3), 3).setUsage(DynamicDrawUsage);
  const cometTone = new BufferAttribute(new Float32Array(COMETS * TAIL), 1).setUsage(DynamicDrawUsage);
  cometGeometry.setAttribute('position', cometPosition);
  cometGeometry.setAttribute('aTone', cometTone);
  cometGeometry.setDrawRange(0, 0);
  const cometPoints = new Points(
    cometGeometry,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-comet',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uPointScale: pointScale },
        vertexShader: /* glsl */ `
          uniform float uPointScale; attribute float aTone; varying float vTone;
          void main() {
            vTone = aTone;
            vec4 view = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * view;
            gl_PointSize = min((0.08 + 0.26 * aTone) * uPointScale / max(-view.z, 0.000001), 120.0);
          }`,
        fragmentShader: /* glsl */ `
          varying float vTone;
          void main() {
            float r = length(gl_PointCoord - 0.5) * 2.0;
            vec3 tone = mix(vec3(0.42, 1.0, 0.52), vec3(1.15, 1.1, 0.72), vTone * vTone);
            gl_FragColor = vec4(tone * (exp(-r * r * 7.0) + (1.0 - smoothstep(0.18, 0.32, r)) * vTone) * vTone * 0.8, 1.0);
          }`
      })
    )
  );
  cometPoints.frustumCulled = false;
  cometPoints.renderOrder = 8;
  cometPoints.onBeforeRender = measure as typeof cometPoints.onBeforeRender;
  world.ground.add(cometPoints);

  const shieldLevel = { value: 0 };
  // Two directions of length one can still give a little more than 1: `facing` is held.
  const bubble = new Mesh(
    disposer.add(new SphereGeometry(1.18, 40, 28)),
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-shield',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: {
          uLevel: shieldLevel,
          uTime: uniforms.uTime,
          uPulse: uniforms.uPulse,
          uDetail: uniforms.uDetail
        },
        vertexShader: /* glsl */ `
          uniform float uTime; varying vec3 vN; varying vec3 vWorld; varying vec3 vLocal;
          void main() {
            vec3 p = position * (1.0 + 0.018 * sin(position.y * 5.0 + uTime * 4.0));
            vec4 world = modelMatrix * vec4(p, 1.0);
            vWorld = world.xyz; vLocal = position; vN = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * world;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uLevel; uniform float uPulse; uniform float uTime; uniform sampler2D uDetail;
          varying vec3 vN; varying vec3 vWorld; varying vec3 vLocal;
          void main() {
            float facing = clamp(abs(dot(normalize(vN), normalize(cameraPosition - vWorld))), 0.0, 1.0);
            float rim = pow(max(1.0 - facing, 0.0), 2.6);
            float line = (1.0 - smoothstep(0.20, 0.30, facing)) * smoothstep(0.02, 0.12, facing);
            float marks = texture2D(uDetail, vLocal.xy * 0.45 + uTime * 0.02).r;
            float shine = smoothstep(0.965, 0.995, dot(normalize(vLocal), normalize(vec3(-0.75, 0.62, 0.30))));
            vec3 tone = vec3(0.34, 0.88, 1.0);
            gl_FragColor = vec4((tone * (0.05 + rim * 0.62 + line * (0.45 + marks * 0.4)) + shine * 0.32) * uLevel * (0.85 + 0.3 * uPulse), 1.0);
          }`
      })
    )
  );
  bubble.renderOrder = 13;
  bubble.frustumCulled = false;
  bubble.visible = false;
  node.add(bubble);

  const spot = new Vector3();
  const speed = new Vector3();
  /** From the note towards the horizon, away from the camera. */
  const behind = new Vector3(0.12, 0.05, -0.35);
  let shield = 0;
  let density = 1;
  let calm = false;
  const amount = (count: number) => Math.max(2, Math.round(count * density));

  const spread = (at: Vector3, count: number, power: number, tones: Color[], size: number, seconds: number) => {
    for (let i = 0; i < amount(count); i += 1) {
      const theta = random() * Math.PI * 2;
      const lift = between(random, -0.5, 1);
      speed.set(Math.cos(theta) * power - 1.6, lift * power + 0.8, Math.sin(theta) * power * 0.8);
      sparks.emit(at, speed.multiplyScalar(between(random, 0.55, 1.2)), tones[i % tones.length], seconds * between(random, 0.7, 1.2), size * between(random, 0.6, 1.3));
    }
  };

  const reset = () => {
    comets.length = 0;
    sparks.clear();
    puffs.clear();
  };

  return {
    node,
    get shield() {
      return shield;
    },
    set shield(value) {
      shield = value;
    },
    get calm() {
      return calm;
    },
    set calm(value) {
      calm = value;
    },
    get density() {
      return density;
    },
    set density(value) {
      density = value;
    },
    sparkle(at, strength) {
      spot.copy(at).add(behind);
      const count = (6 + strength * 3) * (calm ? 0.5 : 1);
      const from = random() * 6.28;
      for (let i = 0; i < amount(count); i += 1) {
        // A fan of stars that opens away from him, seen as a drawing.
        const theta = from + (i / count) * Math.PI * 2;
        const power = between(random, 2.4, 4) * (calm ? 0.5 : 1);
        speed.set(Math.cos(theta) * power * 0.8 - 1.2, Math.sin(theta) * power + 1.1, -Math.cos(theta) * power * 0.35);
        sparks.emit(spot, speed, i % 3 ? gold : pale, between(random, 0.42, 0.66), between(random, 0.24, 0.42));
      }
      if (!calm) sparks.emit(spot, speed.set(-1.2, 0.2, 0), ringTone, 0.38, -(1.5 + strength * 0.5));
    },
    dust(height, power) {
      const count = amount(4 + power * 4);
      for (let i = 0; i < count; i += 1) {
        const side = i % 2 ? 1 : -1;
        const share = between(random, 0.6, 1.2);
        // Opens sideways from the feet and stays low, clear of what comes next.
        spot.set(side * between(random, 0.2, 0.42) - 0.12, PLANET_RADIUS + height + 0.07, between(random, 0, 0.45));
        speed.set((side > 0 ? 1.5 : -3.6) * share, between(random, 0.1, 0.55) * power, between(random, -0.2, 0.7));
        puffs.emit(spot, speed, i % 3 ? chalk : dustShade, between(random, 0.38, 0.62), between(random, 0.24, 0.42) * (0.65 + 0.4 * power));
      }
    },
    stumble(height) {
      for (let i = 0; i < amount(13); i += 1) {
        const theta = random() * Math.PI;
        spot.set(0.35, PLANET_RADIUS + height + between(random, 0.02, 0.3), 0.25);
        speed.set(Math.cos(theta) * 3.4 - 1.2, Math.sin(theta) * 1.5, between(random, -0.4, 1.2));
        puffs.emit(spot, speed, i % 3 ? splinter : chalk, between(random, 0.4, 0.65), between(random, 0.2, 0.4));
      }
    },
    burst(at) {
      spread(at, 22, 3.6, [mint, new Color(0.6, 1.3, 1.5)], 0.46, 0.7);
    },
    send(from, direction, arrive) {
      if (comets.length >= COMETS) {
        const oldest = comets.shift();
        if (oldest && oldest.age < oldest.seconds) oldest.arrive();
      }
      const start = world.ground.worldToLocal(from.clone());
      const to = new Vector3(direction[0], direction[1], direction[2]);
      const fromRadius = start.length();
      start.normalize();
      const angle = start.angleTo(to);
      // Opposite sides have no shortest way: lean towards the camera side.
      if (angle > 2.9) start.z += 0.2;
      comets.push({ age: 0, seconds: 0.36 + angle * 0.3, from: start.normalize(), to, fromRadius, arrive });
    },
    update(seconds, heroHeight) {
      let vertex = 0;
      for (let i = comets.length - 1; i >= 0; i -= 1) {
        const comet = comets[i];
        comet.age += seconds;
        if (comet.age >= comet.seconds + 0.16) {
          comets.splice(i, 1);
          continue;
        }
        if (comet.age >= comet.seconds && comet.age - seconds < comet.seconds) comet.arrive();
      }
      for (const comet of comets) {
        const angle = Math.max(0.001, comet.from.angleTo(comet.to));
        for (let k = 0; k < TAIL; k += 1) {
          const t = clamp01((comet.age - k * 0.009) / comet.seconds);
          const e = t * t * (3 - 2 * t);
          spot
            .copy(comet.from)
            .multiplyScalar(Math.sin((1 - e) * angle) / Math.sin(angle))
            .addScaledVector(comet.to, Math.sin(e * angle) / Math.sin(angle));
          const lift = Math.sin(Math.PI * e) * (0.5 + angle * 0.8);
          spot.multiplyScalar(comet.fromRadius * (1 - e) + (PLANET_RADIUS + 0.2) * e + lift);
          cometPosition.setXYZ(vertex, spot.x, spot.y, spot.z);
          const gone = clamp01((comet.age - comet.seconds) / 0.16);
          cometTone.setX(vertex, (1 - k / TAIL) * (1 - gone));
          vertex += 1;
        }
      }
      cometGeometry.setDrawRange(0, vertex);
      cometPosition.needsUpdate = true;
      cometTone.needsUpdate = true;

      shieldLevel.value += (shield - shieldLevel.value) * (1 - Math.exp(-seconds * 8));
      bubble.visible = shieldLevel.value > 0.01;
      bubble.position.set(0, PLANET_RADIUS + heroHeight + 0.86, 0);
      bubble.scale.setScalar(0.86 + 0.14 * shieldLevel.value);
    },
    reset
  };
};
