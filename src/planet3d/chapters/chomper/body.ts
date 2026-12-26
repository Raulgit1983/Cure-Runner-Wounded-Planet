import {
  Color,
  DynamicDrawUsage,
  FrontSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  ShaderMaterial,
  Vector3,
  type BufferGeometry
} from 'three';
import type { Kit } from '../../contracts';
import { clamp01, smoothstep } from '../../core/random';
import { createInkHullMaterial, lightingGlsl } from '../../render/inkMaterials';
import { mixInk, ToyBuilder } from '../../render/toy';
import { COIL_POINT, CONTROLS, createBodySampler, VERTEBRAE, type BodyPose, type BodySampler } from './bodyCurve';

/**
 * The scaled body: one pressed block per vertebra, all alike, set along the
 * curve. As in the drawing: teal scales, a gold belly with ink seams on the
 * inner side of the bend, a grey ragged crest on the outer side.
 */
export interface ChomperBody {
  readonly node: Group;
  readonly sampler: BodySampler;
  /** 0..1: how far the notes given back have lit the belly, from the coil outwards. */
  lit: number;
  /** Violet light climbing the red neck before the high discharge, 0..1. */
  throat: number;
  /** How bright each neck is: the one that will act stands out. */
  redShade: number;
  goldShade: number;
  /** 0 awake, 1 asleep: one deep slow breath instead of a wave along him. */
  sleep: number;
  place(points: BodyPose, time: number, calm: boolean): void;
}

const PIECE = { scales: 0, belly: 1, crest: 2 } as const;
/** Radius in the middle of the body; the necks are thinner. */
const RADIUS = 0.255;
const COIL_SHARE = COIL_POINT / (CONTROLS - 1);
/** The belly turns a little towards the viewer, as he drew it. */
const BELLY_TURN = 0.5;

/** One vertebra in units of its own radius: +x is the belly, +y towards the coil. */
const createVertebra = () => {
  const builder = new ToyBuilder();
  builder.bone = PIECE.scales;
  builder.block({ a: 1, b: 1, c: 1, n: 2.7 }, 3, (p) => mixInk('#1b6f73', '#46aaa2', 0.55 - p.x * 0.35));
  builder.bone = PIECE.belly;
  builder.block({ a: 0.42, b: 0.9, c: 0.74, n: 3.2 }, 2, (p) => mixInk('#b8952a', '#ecc84e', 0.55 + p.x * 0.8), new Vector3(0.74, 0, 0));
  builder.bone = PIECE.crest;
  const tuft = (z: number, length: number, from: number) =>
    builder.loft({
      path: [new Vector3(-0.78, from - 0.42, z * 0.6), new Vector3(-1.12, from + 0.2, z), new Vector3(-1.12 - length * 0.42, from + length, z * 1.2)],
      profile: (t) => [t > 0.9 ? 0.01 : 0.4 - t * 0.2, t > 0.9 ? 0.01 : 0.15],
      sides: 4,
      paint: (t) => mixInk('#3d7276', '#b4c1bd', t * 1.2)
    });
  tuft(0.12, 1.35, 0.2);
  tuft(-0.34, 0.85, -0.45);
  return builder;
};

export const createBody = ({ uniforms, disposer }: Kit): ChomperBody => {
  const builder = createVertebra();
  const geometry = builder.build();
  /** x: place along the body, y: light of the belly, z: violet light, w: brightness. */
  const states = new InstancedBufferAttribute(new Float32Array(VERTEBRAE * 4), 4).setUsage(DynamicDrawUsage);
  geometry.body.setAttribute('aState', states);

  const material = disposer.add(
    new ShaderMaterial({
      name: 'planet3d-chomper-body',
      side: FrontSide,
      vertexColors: true,
      uniforms: { ...uniforms, uWarm: { value: new Color('#ffd873') }, uBreath: { value: new Color('#a873cf') } },
      // A vertebra that points straight at the viewer has no width: its turn has empty columns.
      vertexShader: /* glsl */ `
        attribute float aBone; attribute vec2 aMark; attribute vec4 aState;
        varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec3 vLocal; varying vec2 vMark;
        varying vec4 vState; varying float vPiece;
        void main() {
          mat4 place = modelMatrix * instanceMatrix;
          mat3 turn = mat3(place);
          vec4 world = place * vec4(position, 1.0);
          vWorld = world.xyz; vLocal = position; vColour = color; vMark = aMark + aState.x * 7.3; vState = aState; vPiece = aBone;
          vec3 turned = turn * (normal / max(vec3(dot(turn[0], turn[0]), dot(turn[1], turn[1]), dot(turn[2], turn[2])), vec3(0.000000001)));
          vNormalW = turned / max(length(turned), 0.000001);
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      // On the axis of a vertebra there is no angle to ask for. Multisampling reads the normal outside the triangle.
      fragmentShader: /* glsl */ `
        ${lightingGlsl}
        uniform sampler2D uDetail; uniform vec3 uWarm; uniform vec3 uBreath;
        varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec3 vLocal; varying vec2 vMark;
        varying vec4 vState; varying float vPiece;

        // Rows of round scales, each lying over the next, drawn with a fine pen.
        float scales(vec2 at) {
          float row = floor(at.y);
          vec2 cell = vec2(fract(at.x + 0.5 * mod(row, 2.0)) - 0.5, fract(at.y));
          float edge = abs(length(vec2(cell.x, cell.y * 0.92)) - 0.5);
          float pen = fwidth(at.y) * 0.75 + 0.035;
          float line = (1.0 - smoothstep(pen * 0.35, pen, edge)) * step(0.0, cell.y);
          return line * (1.0 - smoothstep(0.25, 0.75, fwidth(at.y)));
        }
        void main() {
          vec3 marks = texture2D(uDetail, vMark * 0.7).rgb;
          vec3 albedo = vColour * (1.06 - marks.x * 0.34);
          float belly = 1.0 - step(0.5, abs(vPiece - 1.0));
          float body = 1.0 - step(0.5, vPiece);
          float around = atan(vLocal.z, dot(vLocal.xz, vLocal.xz) > 0.000000000001 ? -vLocal.x : 1.0) / 6.2832 * 13.0;
          float drawn = scales(vec2(around, (vLocal.y * 0.5 + 0.5) * 2.0)) * body;
          albedo *= 1.0 - 0.52 * drawn;
          // The light catches the round middle of every scale.
          albedo = max(vec3(0.0), mix(vec3(dot(albedo, vec3(0.3, 0.59, 0.11))), albedo, 1.12));
          vec3 lit = pencilLight(albedo, vNormalW / max(length(vNormalW), 0.000001), normalize(cameraPosition - vWorld), marks);
          lit = mix(lit, albedo * 1.04, 0.5) * vState.w;
          lit += uWarm * belly * vState.y * (0.32 + 0.05 * uPulse);
          lit += uBreath * vState.z * (0.55 * body + 0.35 * belly);
          gl_FragColor = vec4(lit, 1.0);
        }`
    })
  );
  const made = (shape: BufferGeometry, look: ShaderMaterial) => {
    const mesh = new InstancedMesh(disposer.add(shape), look, VERTEBRAE);
    mesh.frustumCulled = false;
    return disposer.add(mesh);
  };
  const body = made(geometry.body, material);
  const ink = made(geometry.hull, disposer.add(createInkHullMaterial(uniforms, { thickness: 0.026, colour: '#050b14' })));
  body.instanceMatrix.setUsage(DynamicDrawUsage);
  ink.instanceMatrix = body.instanceMatrix;
  const node = new Group();
  node.add(body, ink);

  const sampler = createBodySampler();
  const matrix = new Matrix4();
  const place = new Vector3();
  const along = new Vector3();
  const inner = new Vector3();
  const front = new Vector3();
  /** Roughly towards the viewer: what "front" means for a body lying in the picture. */
  const viewer = new Vector3(-0.3, 0.12, 0.95).normalize();

  return {
    node,
    sampler,
    lit: 0,
    throat: 0,
    redShade: 1,
    goldShade: 1,
    sleep: 0,
    place(points, time, calm) {
      sampler.measure(points);
      const half = (sampler.length / VERTEBRAE) * 0.5;
      for (let i = 0; i < VERTEBRAE; i += 1) {
        const share = (i + 0.5) / VERTEBRAE;
        sampler.at(share, place, along);
        inner.crossVectors(along, viewer).normalize();
        front.crossVectors(inner, along);
        // Towards the viewer, the belly shows itself.
        const cos = Math.cos(BELLY_TURN);
        const sin = Math.sin(BELLY_TURN);
        const ix = inner.x * cos + front.x * sin;
        const iy = inner.y * cos + front.y * sin;
        const iz = inner.z * cos + front.z * sin;
        inner.set(ix, iy, iz);
        const gold = share > COIL_SHARE;
        // The crest points from each head to the coil, so the gold neck runs the other way.
        if (gold) along.negate();
        front.crossVectors(inner, along);
        const breath = 1 + (1 - this.sleep) * (calm ? 0.012 : 0.032) * Math.sin(time * 2.4 - i * 0.42)
          + this.sleep * (calm ? 0.02 : 0.06) * Math.sin(time * 1.6 - i * 0.05);
        const radius = RADIUS * (0.74 + 0.34 * Math.sin(Math.PI * Math.min(1, share * 1.02))) * breath;
        const e = matrix.elements;
        e[0] = inner.x * radius; e[1] = inner.y * radius; e[2] = inner.z * radius;
        e[4] = along.x * half * 1.16; e[5] = along.y * half * 1.16; e[6] = along.z * half * 1.16;
        e[8] = front.x * radius; e[9] = front.y * radius; e[10] = front.z * radius;
        e[12] = place.x; e[13] = place.y; e[14] = place.z;
        body.setMatrixAt(i, matrix);

        const away = gold ? (share - COIL_SHARE) / (1 - COIL_SHARE) : (COIL_SHARE - share) / COIL_SHARE;
        const belly = smoothstep(away - 0.12, away + 0.12, this.lit * 1.24 - 0.12);
        const climb = gold || this.throat <= 0 ? 0 : clamp01(1 - Math.abs(this.throat * 1.15 - away) * 5);
        states.setXYZW(i, share, belly, climb, 1 + ((gold ? this.goldShade : this.redShade) - 1) * smoothstep(0.1, 0.5, away));
      }
      body.instanceMatrix.needsUpdate = true;
      states.needsUpdate = true;
    }
  };
};
