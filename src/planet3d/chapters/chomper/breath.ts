import {
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
  Vector3
} from 'three';
import { CHOMPER_RULES as R, type ChomperSnapshot } from '@/game/systems/boss/ChomperEncounter';
import { PLANET_RADIUS } from '../../content/worldConfig';
import type { Kit } from '../../contracts';
import { between, clamp01, createRandom, mix, smoothstep } from '../../core/random';
import { createInkHullMaterial, createToonMaterial } from '../../render/inkMaterials';
import { bow, createToy, mixInk, ToyBuilder } from '../../render/toy';
import { aheadOf, heightOf } from './arenaSpace';
import { groundAt } from './bodyCurve';
import { CUE_LEAD, sinceCue } from './cue';

/**
 * What crosses the arena: the violet ink of Mateo's marker. A line first shows
 * where it will pass, then a wave rolls along the ground or a spray flies
 * overhead. Every place comes from the rules; this only draws it.
 */
export interface Breath {
  readonly node: Group;
  /** `from`: the mouth of the head that acts. */
  update(snapshot: ChomperSnapshot, from: Vector3, time: number, calm: boolean): void;
}

const DROPS = 46;
const START = aheadOf(R.projectileStartX);
const END = aheadOf(R.projectileEndX);
const LOW = heightOf(R.lowY);
const HIGH = heightOf(R.highY);
const VIOLET = '#7a45a3';
const VIOLET_LIGHT = '#b98ae0';
/** How long the line stays wide and pale once «¡Ahora!» has come. */
const CUE_SECONDS = CUE_LEAD + 0.3;
const CUE_COMES_SECONDS = 0.08;
/** The wave is born with some height: a flat one would be nothing but its black outline. */
const WAVE_LEAST = 0.25;

const createLane = ({ uniforms, disposer }: Kit) => {
  const own = {
    /** x: far end, y: near end, z: height, w: half width. */
    uLane: { value: [START, END, 0, 0.1] },
    uFill: { value: 0 },
    uPale: { value: 0 },
    uAlpha: { value: 0 },
    /** 0: lying on the ground, 1: standing upright, facing us. */
    uStand: { value: 0 },
    /** 1: its height counts from the round ground, 0: from the hero's feet. */
    uFollow: { value: 1 },
    /** 0: a line with arrow heads. 1: two rows of teeth. 2: a quiet band. */
    uKind: { value: 0 }
  };
  const mesh = new Mesh(
    disposer.add(new PlaneGeometry(1, 2, 40, 1)),
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-chomper-lane',
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        uniforms: { ...own, uDetail: uniforms.uDetail, uTime: uniforms.uTime },
        vertexShader: /* glsl */ `
          uniform float uLane[4]; uniform float uStand; uniform float uFollow;
          varying vec2 vAt; varying float vAhead;
          void main() {
            float share = position.x + 0.5;
            float x = mix(uLane[0], uLane[1], share);
            float across = position.y * uLane[3];
            float depth = -across * sqrt(max(1.0 - uStand * uStand, 0.0));
            float ground = sqrt(max(${(PLANET_RADIUS * PLANET_RADIUS).toFixed(1)} - x * x - depth * depth, 0.0));
            vec3 p = vec3(x, mix(${PLANET_RADIUS.toFixed(1)}, ground, uFollow) + uLane[2] + across * uStand, depth);
            vAt = vec2(share, position.y); vAhead = x;
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uDetail; uniform float uFill; uniform float uPale; uniform float uAlpha; uniform float uKind; uniform float uTime;
          varying vec2 vAt; varying float vAhead;
          void main() {
            float marks = texture2D(uDetail, vec2(vAhead * 0.35, vAt.y * 0.09)).r;
            float side = abs(vAt.y);
            // Arrow heads that point the way it will fly: from Chomper to the hero.
            float cell = fract(vAhead * 1.9 - side * 0.42);
            float arrow = smoothstep(0.62, 0.68, cell) * step(side, 0.96);
            float line = 1.0 - smoothstep(0.30, 0.38, side);
            float shape = max(line * 0.75, arrow);
            if (uKind > 0.5) {
              // Two rows of teeth, the upper between the lower: a mouth that will pass.
              float tooth = 1.0 - abs(fract(vAhead * 2.1 + step(0.0, vAt.y) * 0.5) - 0.5) * 2.0;
              shape = smoothstep(0.0, 0.07, side - 1.0 + tooth * 0.86);
            }
            // A drawn ring on the ground: here he may stay.
            float round = length(vec2(vAt.x * 2.0 - 1.0, side));
            float ring = smoothstep(0.80, 0.86, round) * (1.0 - smoothstep(0.94, 1.0, round));
            if (uKind > 1.5) shape = ring + 0.28 * (1.0 - smoothstep(0.5, 0.84, round));
            float filled = 1.0 - smoothstep(uFill - 0.02, uFill + 0.02, vAt.x);
            vec3 ink = mix(vec3(0.60, 0.36, 0.86), vec3(1.0, 0.97, 0.90), uPale);
            float ends = smoothstep(0.0, 0.03, vAt.x) * (1.0 - smoothstep(0.94, 1.0, vAt.x));
            gl_FragColor = vec4(ink * (0.85 + 0.3 * filled), clamp(shape * ends * (0.20 + 0.75 * filled) * uAlpha * (1.0 - marks * 0.35), 0.0, 1.0));
          }`
      })
    )
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.visible = false;
  return { mesh, own };
};

/** A row of curling crests, as wide as the path, rolling towards the hero (-x). */
const createWave = (kit: Kit) => {
  const root = new Object3D();
  const builder = new ToyBuilder();
  const crests: ReadonlyArray<readonly [number, number, number]> = [[-0.82, 0.4, 0.1], [-0.46, 0.52, 0], [0, 0.6, -0.08], [0.45, 0.5, 0.02], [0.8, 0.38, 0.12]];
  for (const [z, tall, back] of crests) {
    builder.loft({
      path: bow(new Vector3(back + 0.3, -0.12, z), new Vector3(back + 0.12, tall * 1.5, z * 1.04), new Vector3(back - 0.42, tall * 0.62, z * 1.1), 7),
      profile: (t) => [t > 0.98 ? 0.004 : 0.3 * (1 - t) ** 0.8 + 0.02, t > 0.98 ? 0.004 : 0.24 * (1 - t * 0.85)],
      sides: 7,
      paint: (t, theta) => (t > 0.8 ? mixInk(VIOLET_LIGHT, '#ff8a4a', (t - 0.8) * 5) : mixInk('#4b2768', VIOLET_LIGHT, t * 0.8 + 0.22 * Math.cos(theta)))
    });
  }
  const toy = createToy(kit, builder, { bones: [root], thickness: 0.024, marks: 0.9, ink: '#0a0614' });
  toy.node.add(root);
  toy.node.visible = false;
  return { toy, root };
};

export const createBreath = (kit: Kit): Breath => {
  const { uniforms, disposer } = kit;
  const node = new Group();
  const lane = createLane(kit);
  /** Under the high discharge: the ground where he may simply stand. */
  const calmBand = createLane(kit);
  const wave = createWave(kit);

  // Long drops of ink, all from one shape.
  const builder = new ToyBuilder();
  builder.loft({
    path: [new Vector3(-0.5, 0, 0), new Vector3(-0.36, 0.0, 0), new Vector3(-0.12, 0.01, 0), new Vector3(0.2, 0, 0), new Vector3(0.62, 0, 0)],
    profile: (t) => {
      const w = [0.02, 0.105, 0.13, 0.075, 0.004][Math.round(t * 4)];
      return [w, w];
    },
    sides: 6,
    paint: (t) => mixInk(VIOLET_LIGHT, VIOLET, t * 0.9),
    depth: new Vector3(0, 0, 1),
    cap: true
  });
  const shape = builder.build();
  const drops = new InstancedMesh(disposer.add(shape.body), disposer.add(createToonMaterial(uniforms, { glow: 'crystal', markScale: 1.2 })), DROPS);
  const dropInk = new InstancedMesh(disposer.add(shape.hull), disposer.add(createInkHullMaterial(uniforms, { thickness: -0.004, colour: '#2b1246' })), DROPS);
  dropInk.instanceMatrix = drops.instanceMatrix.setUsage(DynamicDrawUsage);
  for (const mesh of [drops, dropInk]) {
    mesh.frustumCulled = false;
    mesh.position.y = PLANET_RADIUS;
    disposer.add(mesh);
  }
  node.add(lane.mesh, calmBand.mesh, wave.toy.node, drops, dropInk);
  wave.toy.node.position.y = PLANET_RADIUS;

  const random = createRandom(26);
  /** Each drop's own place in the crowd, always the same. */
  const traits = Array.from({ length: DROPS }, () => ({
    back: between(random, -0.35, 1.35), up: random(), side: between(random, -0.55, 0.55), size: between(random, 0.7, 1.25), turn: random() * Math.PI * 2
  }));
  const matrix = new Matrix4();
  let shown = 0;
  /** One drop at a place, flying along (-1, slope) and stretched. */
  const drop = (x: number, y: number, z: number, long: number, thick: number, slope: number) => {
    if (shown >= DROPS || long < 0.03) return;
    const c = 1 / Math.hypot(1, slope);
    const s = slope * c;
    const e = matrix.elements;
    // The shape's thick end is at -x and leads the way.
    e[0] = c * long; e[1] = -s * long; e[2] = 0;
    e[4] = s * thick; e[5] = c * thick; e[6] = 0;
    e[8] = 0; e[9] = 0; e[10] = thick;
    e[12] = x; e[13] = y; e[14] = z;
    drops.setMatrixAt(shown, matrix);
    shown += 1;
  };

  return {
    node,
    update(s, from, time, calm) {
      const warning = s.phase === 'warning';
      const attacking = s.phase === 'attack';
      const low = s.attack === 'low-wave';
      const high = s.attack === 'high-burst';
      const bite = s.attack === 'bite-lunge';
      shown = 0;

      // ------------------------------------------------------------- the line
      const said = sinceCue(s);
      const cue = smoothstep(0, CUE_COMES_SECONDS, said) * smoothstep(CUE_SECONDS, CUE_SECONDS * 0.7, said);
      lane.mesh.visible = warning || (attacking && s.phaseProgress < 0.6);
      if (lane.mesh.visible) {
        const { own } = lane;
        const at = own.uLane.value;
        at[0] = START + 0.35;
        // What comes low stops at his feet; what comes high goes on over him.
        at[1] = high ? END : 0.7;
        // «¡Ahora!»: larger and pale, once, for whoever has the sound off.
        const wide = (high ? 0.17 : bite ? 0.4 : 0.2) * (high ? 1 : 1 + cue * 0.6);
        at[3] = wide;
        // Same sign at two heights: at his feet, or over his head.
        at[2] = high ? HIGH : wide * 0.9 + 0.05;
        own.uStand.value = high ? 1 : 0.9;
        own.uFollow.value = high ? 0 : 1;
        own.uKind.value = bite ? 1 : 0;
        own.uFill.value = warning ? 0.02 + 1.02 * clamp01(s.phaseProgress * 1.1) : 1.1;
        own.uPale.value = high ? 0 : smoothstep(0, 1, cue);
        own.uAlpha.value = (warning ? smoothstep(0, 0.12, s.phaseProgress) : 1 - smoothstep(0.3, 0.6, s.phaseProgress)) * 0.95;
      }
      calmBand.mesh.visible = high && (warning || attacking);
      if (calmBand.mesh.visible) {
        const { own } = calmBand;
        const at = own.uLane.value;
        at[0] = 1.12;
        at[1] = -1.12;
        at[2] = 0.045;
        at[3] = 0.8;
        own.uKind.value = 2;
        own.uFill.value = 1.1;
        own.uPale.value = 1;
        own.uAlpha.value = 0.7 * (warning ? smoothstep(0.1, 0.35, s.phaseProgress) : 1 - smoothstep(0.75, 1, s.phaseProgress));
      }

      // ---------------------------------------------------- gathering, dripping
      if (warning && !bite) {
        // Ink runs together in the mouth; at the end it leaves for the line.
        const full = smoothstep(0.15, 0.8, s.phaseProgress);
        const off = smoothstep(1 - 0.25 / R.warningSeconds, 1, s.phaseProgress);
        const goal = low ? LOW : HIGH;
        for (let i = 0; i < 12; i += 1) {
          const trait = traits[i];
          const born = smoothstep(i / 16, i / 16 + 0.3, full);
          const round = trait.turn + (calm ? 0 : time * (2.4 + trait.up));
          const wide = mix(0.75, 0.16, born);
          const x = from.x + Math.cos(round) * wide;
          const y = from.y + Math.sin(round) * wide;
          const size = born * trait.size * 0.42;
          drop(mix(x, START + trait.back * 0.3, off), mix(y, goal + trait.up * 0.3 + (low ? groundAt(START, 0) : 0), off), from.z * (1 - off) + trait.side * 0.4, size * (1 + off), size * 1.4, 0);
        }
      } else if (bite && (warning || (attacking && s.phaseProgress < 0.5))) {
        // The drips under the red head in the drawing.
        for (let i = 0; i < 5; i += 1) {
          const trait = traits[i];
          const fall = calm ? 0.35 : (time * 0.9 + trait.up) % 1;
          const y = from.y - 0.35 - fall * fall * 1.6;
          if (y < groundAt(from.x, from.z)) continue;
          const size = 0.3 * (1 - fall * 0.4);
          drop(from.x + trait.side, y, from.z + trait.back * 0.2, size, size, -60);
        }
      }

      // ------------------------------------------------------------ the attack
      const { toy, root } = wave;
      toy.node.visible = attacking && low;
      if (s.projectile && low) {
        const x = aheadOf(s.projectile.x);
        const size = smoothstep(0, 0.12, s.phaseProgress) * smoothstep(1, 0.86, s.phaseProgress);
        root.position.set(x, groundAt(x, 0), 0);
        root.rotation.z = -x / PLANET_RADIUS + (calm ? 0 : Math.sin(time * 13) * 0.05);
        root.scale.set(1, mix(WAVE_LEAST, 1, size) * (calm ? 1 : 1 + Math.sin(time * 9) * 0.05), 0.9 + 0.1 * size);
        toy.pose();
        for (let i = 0; i < 14; i += 1) {
          const trait = traits[i];
          const back = x + 0.35 + Math.abs(trait.back) * 0.9;
          if (back > START + 0.5) continue;
          const hop = calm ? 0.4 : Math.abs(Math.sin(time * 6 + trait.turn));
          drop(back, groundAt(back, 0) + 0.08 + hop * 0.3 * trait.up, trait.side * 1.5, 0.34 * trait.size * size, 0.5 * trait.size * size, 0.5 - hop);
        }
      } else if (s.projectile && high) {
        const x = aheadOf(s.projectile.x);
        const ends = smoothstep(0, 0.08, s.phaseProgress) * smoothstep(1, 0.9, s.phaseProgress);
        for (let i = 0; i < DROPS; i += 1) {
          const trait = traits[i];
          // Loose drops fly in front, as on his sheet; the strokes follow.
          const loose = i % 6 === 0;
          const own = loose ? x - 0.25 - trait.up * 0.5 : x + 0.1 + trait.back * 0.8;
          const flown = START + 0.75 - own;
          if (flown < 0) continue;
          // A fan of marker strokes from one point: it opens upwards, never down.
          const climb = ((i * 7) % DROPS) / DROPS * 0.38;
          const y = HIGH + 0.05 + climb * (flown + 0.25);
          const long = loose ? 0.3 * trait.size : 0.95 + 0.6 * trait.size;
          drop(own, y, trait.side * (0.25 + flown * 0.3), long * ends, (loose ? 0.55 : 0.42 * trait.size) * ends, climb);
        }
      }
      drops.count = dropInk.count = shown;
      drops.instanceMatrix.needsUpdate = true;
    }
  };
};
