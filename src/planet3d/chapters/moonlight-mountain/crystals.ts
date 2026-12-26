import {
  BackSide,
  Color,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  ShaderMaterial,
  Vector3
} from 'three';
import type { Answers, Direction, Kit } from '../../contracts';
import { PLANET_RADIUS } from '../../content/worldConfig';
import { between, createRandom, type Random } from '../../core/random';
import { windowed } from '../../render/arcWindow';
import { GeometryBuilder } from '../../render/GeometryBuilder';
import { lightingGlsl, wavesGlsl } from '../../render/inkMaterials';
import { LIGHT_SLOTS } from '../../render/worldUniforms';
import { pickBud, type Cluster, type MountainLayout } from './layout';
import { frontGlsl, mirrorGlsl, surfaceUniforms, type MountainUniforms } from './mirror';
import { palette } from './skin';

/** What a face is; travels in `aLight.y`. */
const CUT = 0;
const PANE = 1;
const STONE = 2;

export interface ShardPlan {
  foot: Vector3;
  /** Away from the ground, and where its big face looks. */
  up: Vector3;
  face: Vector3;
  /** Radians it leans to its own side; always some, as in the drawing. */
  lean: number;
  height: number;
  width: number;
  /** -1..1: on which side of its width the point is. */
  tip: number;
  light: number;
  /** Beside the path nothing safe comes to a sharp point: that is how danger looks. */
  blunt?: boolean;
}

const pick = <T,>(random: Random, list: readonly T[]) => list[Math.floor(random() * list.length)];
const mirrorTones = palette.mirror.map((hex) => new Color(hex));
const cutTones = palette.cut.map((hex) => new Color(hex));
const rockTones = [...palette.slate, palette.rock[0], palette.rock[2]].map((hex) => new Color(hex));

/**
 * One crystal of Mateo's: a broad flat mirror with a slanted top, thin at the
 * edge, with cut sides that catch another light. 26 triangles.
 */
export const addShard = (builder: GeometryBuilder, random: Random, plan: ShardPlan) => {
  const { foot, up, height, width, tip, light } = plan;
  const flat = plan.face.clone().addScaledVector(up, -plan.face.dot(up)).normalize();
  const side = up.clone().cross(flat).normalize();
  const axis = up.clone().multiplyScalar(Math.cos(plan.lean)).addScaledVector(side, Math.sin(plan.lean));
  const wide = side.clone().multiplyScalar(Math.cos(plan.lean)).addScaledVector(up, -Math.sin(plan.lean));
  const face = flat.clone().addScaledVector(axis, 0.12).normalize();
  const depth = width * between(random, 0.2, 0.28);
  const half = width / 2;
  // Its outline, going round: foot, shoulder, point, shoulder, foot. On the side
  // of the point the shoulder is high, on the other one long slanted cut leads
  // up to it: a blade, as in his pencil lines. A blunt one keeps both high.
  const shoulder = (towards: number) => height * ((plan.blunt ? 0.62 + 0.24 * towards : 0.34 + 0.30 * towards) + between(random, -0.05, 0.05));
  const outline: Array<[number, number]> = [
    [-half * between(random, 0.5, 0.7), 0],
    [half * between(random, 0.5, 0.7), 0],
    [half, shoulder(Math.max(0, tip))],
    [half * tip, height],
    [-half, shoulder(Math.max(0, -tip))]
  ];
  const middle: [number, number] = [0, height * 0.5];
  const heart = outline.reduce<[number, number]>(([x, y], [s, a]) => [x + s / 5, y + a / 5], [0, 0]);
  const inset = outline.map(([s, a], i): [number, number] => (i < 2 ? [s * 0.72, 0] : [heart[0] + (s - heart[0]) * 0.76, heart[1] + (a - heart[1]) * 0.8]));
  const at = (s: number, a: number, d: number) => foot.clone().addScaledVector(wide, s).addScaledVector(axis, a).addScaledVector(face, d);
  const phase = random();
  const paneTone = pick(random, mirrorTones);
  const add = (corners: ReadonlyArray<readonly [number, number, number]>, colour: Color, kind: number) => {
    const points = corners.map(([s, a, d]) => at(s, a, d));
    const normal = points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0])).normalize();
    const ids = corners.map(([s, a, d], i) =>
      builder.vertex({
        position: points[i],
        normal,
        // The outline grows in the plane of the crystal, so its thin edge keeps one clean line.
        hull: wide.clone().multiplyScalar(s / half).addScaledVector(axis, (a - middle[1]) / height).addScaledVector(face, (d / depth) * 0.8).normalize(),
        colour,
        mark: [s, a],
        light: [light, kind],
        along: a / height,
        sway: phase
      })
    );
    for (let i = 1; i < ids.length - 1; i += 1) builder.triangle(ids[0], ids[i], ids[i + 1]);
  };
  for (const front of [1, -1]) {
    const turned = <T,>(list: T[]) => (front > 0 ? list : [...list].reverse());
    add(turned(inset.map(([s, a]) => [s, a, depth * front] as const)), paneTone, PANE);
    outline.forEach((corner, i) => {
      if (i === 0) return;
      const j = (i + 1) % outline.length;
      add(
        turned([
          [corner[0], corner[1], 0],
          [outline[j][0], outline[j][1], 0],
          [inset[j][0], inset[j][1], depth * front],
          [inset[i][0], inset[i][1], depth * front]
        ] as Array<readonly [number, number, number]>),
        cutTones[(i + (front > 0 ? 0 : 2) + Math.floor(phase * 5)) % cutTones.length],
        CUT
      );
    });
  }
};

/** A low cut stone, half sunk: the rubble at the crystals' feet. */
const addStone = (builder: GeometryBuilder, random: Random, foot: Vector3, up: Vector3, along: Vector3, size: number, light: number) => {
  const across = up.clone().cross(along).normalize();
  const sides = 6;
  const turn = random() * 6.28;
  const ring = Array.from({ length: sides }, (_, i) => {
    const theta = turn + (i / sides) * Math.PI * 2;
    const reach = size * between(random, 0.75, 1.2);
    return foot.clone().addScaledVector(along, Math.cos(theta) * reach * 1.35).addScaledVector(across, Math.sin(theta) * reach).addScaledVector(up, -0.12);
  });
  const top = foot.clone().addScaledVector(up, size * between(random, 0.55, 0.85)).addScaledVector(along, size * between(random, -0.4, 0.4));
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % sides];
    const corners = [p, q, top];
    const normal = q.clone().sub(p).cross(top.clone().sub(p)).normalize();
    if (normal.dot(up) < 0) {
      corners.reverse();
      normal.negate();
    }
    const colour = pick(random, rockTones);
    const ids = corners.map((corner) =>
      builder.vertex({
        position: corner,
        normal,
        hull: corner.clone().sub(foot).normalize(),
        colour,
        mark: [corner.dot(along), corner.dot(across) + corner.dot(up)],
        light: [light, STONE],
        along: corner === top ? 1 : 0
      })
    );
    builder.triangle(ids[0], ids[1], ids[2]);
  });
};

/** [height, width, shift along the path, shift across it, lean] of each crystal in a cluster. */
type Member = readonly [number, number, number, number, number];
const MEMBERS: Record<Cluster['kind'], readonly Member[]> = {
  wall: [
    [3.7, 1.75, 0.1, 0, 0.42], [3.2, 0.85, -0.6, -0.35, -0.3], [2.5, 0.78, 0.95, 0.3, 0.62], [2.2, 0.7, -1.0, 0.4, -0.72],
    [1.5, 0.55, 0.25, 0.75, -0.24]
  ],
  great: [[5.8, 1.8, 0, 0, -0.26], [4.7, 1.15, 0.95, -0.3, 0.36], [3.7, 0.95, -0.95, 0.25, -0.5]],
  small: [[0.85, 0.32, 0, 0, 0.36], [0.6, 0.24, -0.26, 0.1, -0.5], [0.42, 0.18, 0.3, 0.12, 0.85]],
  cap: [[1.9, 0.75, 0, 0, 0.3], [1.5, 0.5, 0.6, 0.2, 0.66], [1.3, 0.42, -0.6, 0, -0.55]]
};

const tipGlsl = /* glsl */ `
  uniform float uTip; uniform vec3 uMoonDir;
  /** In the ending they lean towards the moon, the more the higher up. */
  vec3 tipped(vec3 world, vec3 foot, float height) {
    vec3 up = normalize(foot);
    vec3 across = uMoonDir - up * dot(uMoonDir, up);
    return world + across * height * 0.30 * uTip;
  }
`;
const growGlsl = /* glsl */ `
  #ifdef USE_INSTANCING
    attribute vec2 aGrow;
    /** Asleep it is a stub in the ground; awake it stands. */
    vec3 grown(vec3 p) { return p * vec3(0.55 + 0.45 * aGrow.x, 0.30 + 0.70 * aGrow.x, 0.55 + 0.45 * aGrow.x); }
  #else
    vec3 grown(vec3 p) { return p; }
  #endif
`;

const createMaterials = ({ uniforms, disposer }: Kit, own: MountainUniforms) => {
  const shared = surfaceUniforms(uniforms, own);
  const body = disposer.add(
    new ShaderMaterial({
      name: 'mountain-crystal',
      vertexColors: true,
      uniforms: shared,
      vertexShader: /* glsl */ `
        uniform float uLight[${LIGHT_SLOTS}];
        attribute vec2 aLight; attribute vec2 aMark; attribute float aAlong; attribute float aSway;
        ${tipGlsl}
        ${growGlsl}
        varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec3 vLocal; varying vec2 vMark;
        varying float vLit; flat varying float vKind; varying float vAlong; flat varying float vPhase; varying float vNod;
        void main() {
          mat4 place = modelMatrix;
          float light = 0.0;
          vNod = 0.0;
          #ifdef USE_INSTANCING
            place = modelMatrix * instanceMatrix;
            light = clamp(aGrow.x, 0.0, 1.0);
            vNod = aGrow.y;
          #else
            light = uLight[int(aLight.x + 0.5)];
          #endif
          vec4 world = place * vec4(grown(position), 1.0);
          if (aLight.y < 1.5) world.xyz = tipped(world.xyz, world.xyz, aMark.y);
          vWorld = world.xyz;
          vLocal = normalize(world.xyz * mat3(modelMatrix));
          vNormalW = normalize(mat3(place) * normal);
          vColour = color; vMark = aMark; vKind = aLight.y; vAlong = aAlong; vPhase = aSway;
          // Light rises in a crystal from its foot.
          vLit = aLight.y > 1.5 ? light : smoothstep(aAlong * 0.75, aAlong * 0.75 + 0.25, light);
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      // `lit` and `along` are bounded: multisampling reads both outside the triangle.
      fragmentShader: /* glsl */ `
        ${lightingGlsl}
        ${wavesGlsl}
        ${mirrorGlsl}
        ${frontGlsl}
        uniform sampler2D uDetail; uniform vec3 uCore; uniform float uTip;
        varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec3 vLocal; varying vec2 vMark;
        varying float vLit; flat varying float vKind; varying float vAlong; flat varying float vPhase; varying float vNod;
        void main() {
          vec3 n = normalize(vNormalW);
          vec3 view = normalize(cameraPosition - vWorld);
          vec3 marks = texture2D(uDetail, vMark * 0.45 + vPhase).rgb;
          vec2 run = runningLight(vWorld);
          float wave = lightWaves(vLocal);
          float lit = clamp(vLit, 0.0, 1.0) * run.y;
          float along = clamp(vAlong, 0.0, 1.0);
          if (vKind > 1.5) {
            vec3 stone = vColour * (1.0 - marks.x * 0.28) * (1.0 + 0.25 * lit);
            vec3 drawn = pencilLight(stone, n, view, marks) + uCore * (wave * 0.12 + run.x * 0.15);
            gl_FragColor = vec4(drawn, 1.0);
            return;
          }
          // Asleep: the same crystal behind smoke. Awake: Mateo's lilac, blue and mint.
          vec3 grey = vec3(dot(vColour, vec3(0.3, 0.59, 0.11)));
          vec3 asleep = mix(grey, vColour, 0.7) * vec3(0.40, 0.44, 0.56);
          vec3 awake = vColour * mix(vec3(0.74, 0.97, 0.88), vec3(1.02, 0.98, 1.10), smoothstep(0.1, 0.8, along));
          awake *= mix(vec3(1.0), vec3(1.16, 0.95, 1.14), smoothstep(0.42, 0.95, uProgress));
          vec3 albedo = mix(asleep, awake, lit) * (1.06 - marks.x * 0.30);
          vec3 colour = pencilLight(albedo, n, view, marks);
          if (vKind > 0.5) {
            vec3 r = reflect(-view, n);
            r = normalize(mix(r, uMoonDir, uTip * 0.35));
            vec3 seen = mirrored(vWorld, r, 0.30) * (0.45 + vColour * 0.75);
            colour = mix(colour, seen * (1.0 - marks.x * 0.18), 0.22 + 0.36 * lit);
            // Two strokes of light, as one draws a mirror. They slide as he runs past.
            float bar = vMark.x * 1.1 + vMark.y * 0.62 + vWorld.x * 0.28 + vPhase * 3.0;
            bar = abs(fract(bar * 0.36) - 0.5);
            float strokes = 2.0 - smoothstep(0.055, 0.075, bar) - smoothstep(0.008, 0.016, abs(bar - 0.125));
            colour += (uSkyGlow * 0.4 + 0.35) * strokes * (0.05 + 0.20 * lit) * (1.0 - marks.x * 0.6);
          }
          float inner = pow(max(1.0 - clamp(dot(n, view), 0.0, 1.0), 0.0), 1.6);
          vec3 glow = mix(uCore, vColour, 0.65);
          colour += glow * lit * (0.05 + 0.13 * inner + (0.06 + 0.08 * (1.0 - along)) * uMoonBeat) * (vKind > 0.5 ? 0.8 : 1.15);
          colour += uCore * (wave * 0.30 + vNod * 0.35) + uMoonlight * run.x * 0.75;
          colour += uMoonlight * uTip * lit * along * (0.05 + 0.12 * uMoonBeat);
          gl_FragColor = vec4(colour, 1.0);
        }`
    })
  );
  const ink = disposer.add(
    new ShaderMaterial({
      name: 'mountain-crystal-ink',
      side: BackSide,
      uniforms: { uTip: own.uTip, uMoonDir: own.uMoonDir, uInk: { value: new Color(palette.ink) } },
      vertexShader: /* glsl */ `
        attribute vec3 aHull; attribute vec2 aMark; attribute vec2 aLight;
        ${tipGlsl}
        ${growGlsl}
        void main() {
          mat4 place = modelMatrix;
          float thin = 1.0;
          #ifdef USE_INSTANCING
            place = modelMatrix * instanceMatrix;
            thin = 0.45 + 0.55 * clamp(aGrow.x, 0.0, 1.0);
          #endif
          vec4 world = place * vec4(grown(position), 1.0);
          if (aLight.y < 1.5) world.xyz = tipped(world.xyz, world.xyz, aMark.y);
          float away = distance(cameraPosition, world.xyz);
          world.xyz += normalize(mat3(place) * aHull) * (0.016 + away * 0.0012) * thin;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: `uniform vec3 uInk; void main() { gl_FragColor = vec4(uInk, 1.0); }`
    })
  );
  return { body, ink };
};

const directionOf = (angle: number, latitude: number) => {
  const lift = (latitude * Math.PI) / 180;
  return new Vector3(Math.sin(angle) * Math.cos(lift), Math.cos(angle) * Math.cos(lift), Math.sin(lift));
};

export interface Crystals {
  readonly node: Group;
  readonly answers: Answers;
  showArc(travel: number, whole: boolean): void;
  setDetail(level: 0 | 1 | 2): void;
  update(seconds: number): void;
}

/** All that stands on the ground: the wall, the tall ones, the caps, and the buds that answer. */
export const createCrystals = (kit: Kit, own: MountainUniforms, layout: MountainLayout): Crystals => {
  const { disposer } = kit;
  const random = createRandom(1919);
  const node = new Group();
  const materials = createMaterials(kit, own);
  // The same paint for the many small ones. Shared with the wall, the renderer
  // would have to choose its program again twice in every picture.
  const forMany = createMaterials(kit, own);

  const builder = new GeometryBuilder();
  layout.clusters.forEach(({ kind, angle, latitude, light, size }, index) => {
    const up = directionOf(angle, latitude);
    const forward = new Vector3(Math.cos(angle), -Math.sin(angle), 0);
    const across = forward.clone().cross(up);
    // No two clusters lean the same way round.
    const flip = index % 2 ? -1 : 1;
    for (const [height, width, shift, step, lean] of MEMBERS[kind]) {
      const place = up
        .clone()
        .multiplyScalar(PLANET_RADIUS)
        .addScaledVector(forward, shift * size * flip)
        .addScaledVector(across, step * size)
        .normalize();
      // Its big face looks to the running camera, a little different each time.
      const face = forward.clone().multiplyScalar(-0.73).addScaledVector(across, 0.68).applyAxisAngle(place, between(random, -0.5, 0.5));
      if (latitude < -45 || latitude > 45) face.applyAxisAngle(place, random() * 1.5);
      addShard(builder, random, {
        foot: place.clone().multiplyScalar(PLANET_RADIUS - 0.16),
        up: place,
        face,
        lean: lean * flip * between(random, 0.8, 1.2),
        height: height * size * between(random, 0.88, 1.12),
        width: width * size * between(random, 0.9, 1.15),
        tip: Math.sign(lean) * flip * between(random, 0.35, 0.95),
        light,
        blunt: kind === 'small'
      });
    }
    const stones = kind === 'small' ? 1 : 3;
    for (let i = 0; i < stones; i += 1) {
      const place = up
        .clone()
        .multiplyScalar(PLANET_RADIUS)
        .addScaledVector(forward, between(random, -1.1, 1.1) * size)
        .addScaledVector(across, (kind === 'small' ? 0.25 : 0.95) * size)
        .normalize();
      addStone(builder, random, place.clone().multiplyScalar(PLANET_RADIUS), place, forward, (kind === 'small' ? 0.2 : 0.42) * between(random, 0.7, 1.2), light);
    }
  });
  const geometry = disposer.add(builder.build());
  const arc = windowed(geometry);
  const wall = new Mesh(geometry, materials.body);
  const wallInk = new Mesh(geometry, materials.ink);

  // The buds: one small group of crystals, many times.
  const { buds } = layout;
  const budBuilder = new GeometryBuilder();
  const up = new Vector3(0, 1, 0);
  for (const [height, width, x, z, lean] of [[0.8, 0.26, 0, 0, 0.3], [0.56, 0.2, -0.17, 0.05, -0.46], [0.4, 0.16, 0.18, 0.08, 0.8]] as const) {
    addShard(budBuilder, random, { foot: new Vector3(x, -0.08, z), up, face: new Vector3(0, 0, 1), lean, height, width, tip: Math.sign(lean) * 0.6, light: -1, blunt: true });
  }
  const budGeometry = disposer.add(budBuilder.build());
  const state = new InstancedBufferAttribute(new Float32Array(buds.length * 2), 2).setUsage(DynamicDrawUsage);
  budGeometry.setAttribute('aGrow', state);
  const budMesh = new InstancedMesh(budGeometry, forMany.body, buds.length);
  const budInk = new InstancedMesh(budGeometry, forMany.ink, buds.length);
  budInk.instanceMatrix = budMesh.instanceMatrix;
  const matrix = new Matrix4();
  buds.forEach(({ direction, angle }, index) => {
    const away = new Vector3(...(direction as unknown as [number, number, number]));
    const forward = new Vector3(Math.cos(angle), -Math.sin(angle), 0);
    const across = forward.clone().cross(away);
    const face = forward.clone().multiplyScalar(-0.73).addScaledVector(across, 0.68).applyAxisAngle(away, between(random, -0.4, 0.4)).normalize();
    const size = between(random, 0.8, 1.05);
    matrix.makeBasis(away.clone().cross(face).multiplyScalar(index % 2 ? size : -size), away.clone().multiplyScalar(size), face.multiplyScalar(index % 2 ? size : -size));
    matrix.setPosition(away.multiplyScalar(PLANET_RADIUS));
    budMesh.setMatrixAt(index, matrix);
  });

  node.add(wall, wallInk, budMesh, budInk);
  for (const child of node.children) child.frustumCulled = false;
  disposer.add(budMesh);
  disposer.add(budInk);

  const grow = new Float32Array(buds.length);
  const push = new Float32Array(buds.length);
  const nod = new Float32Array(buds.length);
  const target = new Uint8Array(buds.length);
  const claimed = new Uint8Array(buds.length);
  /** Turn in which each one last answered, so the same one is not asked twice running. */
  const turns = new Uint32Array(buds.length);
  let turn = 0;
  const isClaimed = (index: number) => claimed[index] === 1;
  const restedSince = (index: number) => turns[index];

  const answers: Answers = {
    sites: buds as ReadonlyArray<{ direction: Direction; angle: number; latitude: number }>,
    claim(travel) {
      const index = pickBud(buds, isClaimed, restedSince, travel);
      if (index === null) return null;
      claimed[index] = 1;
      turns[index] = ++turn;
      return index;
    },
    wake(index) {
      target[index] = 1;
      nod[index] = 1;
    },
    wakeAll() {
      target.fill(1);
      claimed.fill(1);
    },
    sleep() {
      target.fill(0);
      claimed.fill(0);
      turns.fill(0);
    }
  };

  return {
    node,
    answers,
    showArc: (travel, whole) => arc.show(travel, whole),
    setDetail(level) {
      budInk.visible = level < 1;
      budMesh.visible = level < 2;
    },
    update(seconds) {
      if (seconds <= 0) return;
      for (let i = 0; i < buds.length; i += 1) {
        // A light spring: it stands up with a small bounce and settles.
        push[i] += ((target[i] - grow[i]) * 150 - push[i] * 13) * seconds;
        grow[i] = Math.max(0, grow[i] + push[i] * seconds);
        nod[i] *= Math.exp(-seconds * 3);
        state.setXY(i, grow[i], nod[i]);
      }
      state.needsUpdate = true;
    }
  };
};
