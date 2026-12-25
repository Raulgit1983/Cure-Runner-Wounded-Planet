import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  Points,
  Quaternion,
  ShaderMaterial,
  ShapeUtils,
  Vector2,
  Vector3,
  type PerspectiveCamera
} from 'three';
import { BEAT_ANGLE, PLANET_RADIUS, planetPalette } from '../content/worldConfig';
import { smoothstep } from '../core/random';
import type { CourseNote } from '../game/course';
import type { Disposer } from '../render/disposer';
import { lightingGlsl } from '../render/inkMaterials';
import type { WorldUniforms } from '../render/worldUniforms';

/**
 * The gold notes: hand-drawn silhouettes cut out of something thick. They face
 * the player and sway, because a full turn would hide the drawing half the time.
 */
const DEPTH = 0.075;
const CAPACITY = 48;
/** Where the opening and the finale are seen from; opposite the moon. */
const TOWARDS_VIEWER = new Vector3(-0.9, 0, 0.44);

type Outline = Array<[number, number]>;

/** A wobbly tilted note head. */
const head = (cx: number, cy: number, phase: number): Outline =>
  Array.from({ length: 22 }, (_, i) => {
    const theta = (i / 22) * Math.PI * 2;
    const wobble = 1 + 0.045 * Math.sin(theta * 3 + phase);
    const x = Math.cos(theta) * 0.225 * wobble;
    const y = Math.sin(theta) * 0.16 * wobble;
    const tilt = 0.36;
    return [cx + x * Math.cos(tilt) - y * Math.sin(tilt), cy + x * Math.sin(tilt) + y * Math.cos(tilt)];
  });

/** Origin at the visual centre of the note. */
const SINGLE: Outline[] = [
  head(-0.1, -0.3, 0.4),
  [[0.055, -0.27], [0.12, -0.26], [0.135, 0.06], [0.125, 0.5], [0.05, 0.51], [0.06, 0.1]],
  [[0.07, 0.5], [0.13, 0.49], [0.19, 0.36], [0.33, 0.24], [0.375, 0.07], [0.335, -0.06], [0.31, 0.06], [0.23, 0.17], [0.1, 0.23]]
];
const PAIR: Outline[] = [
  head(-0.32, -0.33, 1.2),
  head(0.2, -0.24, 3.1),
  [[-0.175, -0.3], [-0.11, -0.29], [-0.1, 0.05], [-0.105, 0.36], [-0.185, 0.35], [-0.17, 0.02]],
  [[0.345, -0.21], [0.41, -0.2], [0.42, 0.12], [0.415, 0.45], [0.335, 0.44], [0.35, 0.1]],
  [[-0.2, 0.25], [0.1, 0.29], [0.42, 0.345], [0.43, 0.505], [0.1, 0.46], [-0.205, 0.415]]
];

const buildNote = (outlines: Outline[]) => {
  const positions: number[] = [];
  const normals: number[] = [];
  const hulls: number[] = [];
  const indices: number[] = [];
  const push = (x: number, y: number, z: number, n: number[], h: number[]) => {
    positions.push(x, y, z);
    normals.push(...n);
    hulls.push(...h);
    return positions.length / 3 - 1;
  };
  for (const raw of outlines) {
    const contour = raw.map(([x, y]) => new Vector2(x, y));
    if (ShapeUtils.isClockWise(contour)) contour.reverse();
    const count = contour.length;
    const outward = contour.map((_, i) => {
      const before = contour[(i + count - 1) % count];
      const after = contour[(i + 1) % count];
      return new Vector2(after.y - before.y, before.x - after.x).normalize();
    });
    for (const face of [1, -1]) {
      // The rim is pulled in a little and tilted: a soft worn edge.
      const ids = contour.map((point, i) => {
        const n = new Vector3(outward[i].x * 0.55, outward[i].y * 0.55, face).normalize();
        const h = new Vector3(outward[i].x, outward[i].y, face * 0.7).normalize();
        return push(point.x, point.y, face * DEPTH, n.toArray(), h.toArray());
      });
      for (const [a, b, c] of ShapeUtils.triangulateShape(contour, [])) {
        if (face > 0) indices.push(ids[a], ids[b], ids[c]);
        else indices.push(ids[a], ids[c], ids[b]);
      }
    }
    const rim = contour.map((point, i) => {
      const n = [outward[i].x, outward[i].y, 0];
      return [1, -1].map((face) => {
        const h = new Vector3(outward[i].x, outward[i].y, face * 0.7).normalize().toArray();
        return push(point.x, point.y, face * DEPTH, n, h);
      });
    });
    for (let i = 0; i < count; i += 1) {
      const [a, b] = rim[i];
      const [c, d] = rim[(i + 1) % count];
      indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geometry.setAttribute('aHull', new BufferAttribute(new Float32Array(hulls), 3));
  geometry.setIndex(indices);
  return geometry;
};

export interface NoteField {
  readonly node: Group;
  /** 0..1: the finale's spiral of notes around the planet. */
  spiral: number;
  /** Notes in that spiral: a few for the opening, many for the finale. */
  spiralCount: number;
  update(
    notes: readonly CourseNote[],
    travel: number,
    time: number,
    pulse: number,
    camera: PerspectiveCamera,
    calm: boolean
  ): void;
  /** Where a note of the course is drawn right now. */
  locate(note: CourseNote, travel: number, out: Vector3): Vector3;
}

export const createNoteField = (uniforms: WorldUniforms, disposer: Disposer): NoteField => {
  const material = disposer.add(
    new ShaderMaterial({
      name: 'planet3d-note',
      uniforms: { ...uniforms },
      vertexShader: /* glsl */ `
        varying vec3 vNormalW; varying vec3 vWorld; varying vec3 vLocal;
        void main() {
          mat4 place = modelMatrix * instanceMatrix;
          vec4 world = place * vec4(position, 1.0);
          vWorld = world.xyz; vLocal = position;
          vNormalW = normalize(mat3(place) * normal);
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */ `
        ${lightingGlsl}
        uniform sampler2D uDetail;
        varying vec3 vNormalW; varying vec3 vWorld; varying vec3 vLocal;
        void main() {
          vec3 n = normalize(vNormalW);
          vec3 view = normalize(cameraPosition - vWorld);
          vec3 marks = texture2D(uDetail, vLocal.xy * 0.75 + 0.2).rgb;
          vec3 gold = mix(vec3(0.90, 0.46, 0.07), vec3(1.0, 0.74, 0.22), smoothstep(-0.45, 0.5, vLocal.y + vLocal.x * 0.4));
          // Against the orange dawn: paler, creamier, a thicker line around it.
          float dawn = smoothstep(0.62, 0.84, uProgress) * (1.0 - 0.75 * uGlory.y);
          gold = mix(gold, mix(vec3(1.0, 0.64, 0.17), vec3(1.0, 0.89, 0.50), smoothstep(-0.4, 0.35, vLocal.y + vLocal.x * 0.4)), dawn);
          gold *= 1.0 - marks.x * mix(0.30, 0.18, dawn);
          vec3 lit = pencilLight(gold, n, view, marks) * 0.5;
          float front = clamp(dot(n, view), 0.0, 1.0);
          // Lit from inside: this is what the bloom picks up.
          vec3 colour = lit + gold * (0.76 + 0.10 * dawn + 0.26 * uPulse) + vec3(0.46, 0.30, 0.10) * pow(front, 6.0);
          gl_FragColor = vec4(colour, 1.0);
        }`
    })
  );
  const ink = disposer.add(
    new ShaderMaterial({
      name: 'planet3d-note-ink',
      side: BackSide,
      uniforms: { uInk: { value: new Color(planetPalette.ink) }, uProgress: uniforms.uProgress },
      vertexShader: /* glsl */ `
        uniform float uProgress;
        attribute vec3 aHull;
        void main() {
          mat4 place = modelMatrix * instanceMatrix;
          vec4 world = place * vec4(position, 1.0);
          float away = distance(cameraPosition, world.xyz);
          world.xyz += normalize(mat3(place) * aHull) * (0.020 + away * 0.0014) * (1.0 + 0.45 * smoothstep(0.62, 0.84, uProgress)) * min(1.0, length(place[0].xyz));
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: `uniform vec3 uInk; void main() { gl_FragColor = vec4(uInk, 1.0); }`
    })
  );

  const node = new Group();
  const sets = [SINGLE, PAIR].map((outline) => {
    const geometry = disposer.add(buildNote(outline));
    const body = new InstancedMesh(geometry, material, CAPACITY);
    const line = new InstancedMesh(geometry, ink, CAPACITY);
    line.instanceMatrix = body.instanceMatrix;
    body.instanceMatrix.setUsage(DynamicDrawUsage);
    for (const mesh of [body, line]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      disposer.add(mesh);
      node.add(mesh);
    }
    return { body, line, count: 0 };
  });

  // One soft halo per note, behind it, so gold still reads on the pale moon.
  const haloCapacity = CAPACITY * 2;
  const haloGeometry = disposer.add(new BufferGeometry());
  const haloPosition = new BufferAttribute(new Float32Array(haloCapacity * 3), 3).setUsage(DynamicDrawUsage);
  const haloSize = new BufferAttribute(new Float32Array(haloCapacity), 1).setUsage(DynamicDrawUsage);
  haloGeometry.setAttribute('position', haloPosition);
  haloGeometry.setAttribute('aSize', haloSize);
  const haloPower = new BufferAttribute(new Float32Array(haloCapacity), 1).setUsage(DynamicDrawUsage);
  haloGeometry.setAttribute('aPower', haloPower);
  const pointScale = { value: 1 };
  const halos = new Points(
    haloGeometry,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-note-halo',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uPulse: uniforms.uPulse, uProgress: uniforms.uProgress, uPointScale: pointScale },
        vertexShader: /* glsl */ `
          uniform float uPointScale; uniform float uPulse; attribute float aSize; attribute float aPower;
          varying float vPower;
          void main() {
            vPower = aPower;
            vec4 view = viewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * view;
            gl_PointSize = min(aSize * (1.0 + 0.16 * uPulse) * uPointScale / -view.z, 220.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform float uProgress; varying float vPower;
          void main() {
            float r = length(gl_PointCoord - 0.5) * 2.0;
            gl_FragColor = vec4(vec3(1.0, 0.62, 0.20) * exp(-r * r * 4.2) * smoothstep(1.0, 0.65, r) * 0.42 * vPower * (1.0 - 0.6 * smoothstep(0.62, 0.84, uProgress)), 1.0);
          }`
      })
    )
  );
  halos.frustumCulled = false;
  halos.renderOrder = 6;
  halos.onBeforeRender = (renderer, _scene, camera) => {
    const target = renderer.getRenderTarget();
    const height = target ? target.height : renderer.domElement.height;
    pointScale.value = height * camera.projectionMatrix.elements[5] * 0.5;
  };
  node.add(halos);

  const position = new Vector3();
  const scale = new Vector3();
  const face = new Quaternion();
  const turn = new Quaternion();
  const matrix = new Matrix4();
  const axisY = new Vector3(0, 1, 0);
  const axisZ = new Vector3(0, 0, 1);
  let spiral = 0;
  let spiralCount = 34;

  const locate = (note: CourseNote, travel: number, out: Vector3) => {
    const angle = note.beat * BEAT_ANGLE - travel;
    const radius = PLANET_RADIUS + note.height;
    return out.set(Math.sin(angle) * radius, Math.cos(angle) * radius, 0);
  };

  return {
    node,
    get spiral() {
      return spiral;
    },
    set spiral(value) {
      spiral = value;
    },
    get spiralCount() {
      return spiralCount;
    },
    set spiralCount(value) {
      spiralCount = value;
    },
    locate,
    update(notes, travel, time, pulse, camera, calm) {
      let halo = 0;
      for (const set of sets) set.count = 0;
      const put = (shape: 'single' | 'pair', size: number, yaw: number, roll: number, power = 1) => {
        const set = sets[shape === 'single' ? 0 : 1];
        if (size <= 0.01 || set.count >= CAPACITY || halo >= haloCapacity) return;
        face.copy(camera.quaternion);
        face.multiply(turn.setFromAxisAngle(axisZ, roll));
        face.multiply(turn.setFromAxisAngle(axisY, yaw));
        matrix.compose(position, face, scale.setScalar(size));
        set.body.setMatrixAt(set.count, matrix);
        set.count += 1;
        haloPosition.setXYZ(halo, position.x, position.y, position.z);
        haloSize.setX(halo, size * 1.9);
        haloPower.setX(halo, power);
        halo += 1;
      };

      const here = travel / BEAT_ANGLE;
      for (const note of notes) {
        if (note.state === 'collected') continue;
        const ahead = note.beat - here;
        if (ahead < -2.6 || ahead > 9) continue;
        locate(note, travel, position);
        const phase = note.beat * 1.7;
        position.y += (calm ? 0 : Math.sin(time * 2.1 + phase) * 0.045) + pulse * 0.09;
        // Grows in behind the horizon; a missed one drifts off smaller.
        const size =
          smoothstep(9, 6.5, ahead) * (note.state === 'missed' ? smoothstep(-2.6, -0.6, ahead) * 0.8 : 1);
        const yaw = calm ? 0.25 : Math.sin(time * 1.5 + phase) * 0.62;
        // Behind a hazard it stays dim until the hazard has been read.
        const power = note.quiet ? smoothstep(2.4, 1.2, ahead) : 1;
        put(note.shape, size * (1 + pulse * 0.07), yaw, Math.sin(phase) * 0.12, power);
      }

      if (spiral > 0.01) {
        const total = spiralCount;
        for (let i = 0; i < total; i += 1) {
          const climb = (i / total + time * (calm ? 0.012 : 0.03)) % 1;
          const theta = climb * Math.PI * 5 + (i % 2) * Math.PI + time * (calm ? 0.05 : 0.16);
          const radius = 12.6 + Math.sin(climb * Math.PI) * 2.2;
          position.set(
            Math.cos(theta) * radius,
            -13 + climb * 32,
            Math.sin(theta) * radius
          );
          // None of them passes in front of the hero.
          const near = smoothstep(0.05, 0.4, position.dot(TOWARDS_VIEWER) / radius);
          const level = smoothstep(7, 9, position.y) * smoothstep(19, 17, position.y);
          const size = 1.9 * spiral * Math.sin(climb * Math.PI) ** 0.6 * (1 - near * level);
          put(i % 3 === 0 ? 'pair' : 'single', size, Math.sin(time * 1.1 + i) * 0.5, Math.sin(i * 2.3) * 0.2);
        }
      }

      for (const set of sets) {
        set.body.count = set.count;
        set.line.count = set.count;
        set.body.instanceMatrix.needsUpdate = true;
      }
      haloGeometry.setDrawRange(0, halo);
      haloPosition.needsUpdate = true;
      haloSize.needsUpdate = true;
      haloPower.needsUpdate = true;
    }
  };
};
