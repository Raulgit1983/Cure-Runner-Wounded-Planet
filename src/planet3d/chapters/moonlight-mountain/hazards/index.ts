import { BackSide, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, Object3D, ShaderMaterial, Vector3, type BufferGeometry } from 'three';
import type { CourseHazard, CourseView, HazardField, Kit, World } from '../../../contracts';
import { PLANET_RADIUS } from '../../../content/worldConfig';
import { clamp01, smoothstep } from '../../../core/random';
import { lightingGlsl } from '../../../render/inkMaterials';
import { mirrorGlsl, surfaceUniforms, type MountainUniforms } from '../mirror';
import { palette } from '../skin';
import { createFan, createHangingCrown, createHangingMirror, createSaw, createSlab, HANG_FROM } from './shapes';

/** Radians of ground after which something is over the horizon. */
const LOW_SIGHT = 1.25;
const HIGH_SIGHT = 1.75;
const PER_KIND = 5;
const LEDGES = 3;
const MOST_SLABS = 12;
const LYING = 0.05;
/** Beats of ground for each slab. */
const SLAB_BEATS = 0.75;

/** Each piece carries: what it has become (0 danger, 1 safe), how far it has crumpled, its own phase. */
const createMaterials = ({ uniforms, disposer }: Kit, own: MountainUniforms, swing: { value: number }) => {
  const pose = /* glsl */ `
    attribute vec3 aState; attribute float aSway;
    uniform float uSwing;
    /** What hangs swings a little from where it is held. */
    vec3 posed(vec3 p) {
      float turn = uSwing * (aState.z > 0.5 ? 1.0 : -1.0) * aSway;
      vec2 arm = vec2(p.x, p.y - ${HANG_FROM.toFixed(2)});
      p.xy = vec2(arm.x * cos(turn) - arm.y * sin(turn), arm.x * sin(turn) + arm.y * cos(turn) + ${HANG_FROM.toFixed(2)});
      return p;
    }`;
  const body = disposer.add(
    new ShaderMaterial({
      name: 'mountain-hazard',
      vertexColors: true,
      uniforms: { ...surfaceUniforms(uniforms, own), uSwing: swing },
      vertexShader: /* glsl */ `
        attribute vec2 aMark; attribute vec2 aLight; attribute float aAlong;
        ${pose}
        varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec2 vMark; varying float vAlong; varying vec3 vState; flat varying float vKind;
        void main() {
          mat4 place = modelMatrix * instanceMatrix;
          vec4 world = place * vec4(posed(position), 1.0);
          vWorld = world.xyz; vColour = color; vMark = aMark; vAlong = aAlong; vState = aState; vKind = aLight.y;
          vNormalW = normalize(mat3(place) * normal);
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      // `tone`, not vColour: multisampling reads this outside the triangle, and a needle goes from dark to white.
      fragmentShader: /* glsl */ `
        ${lightingGlsl}
        ${mirrorGlsl}
        uniform sampler2D uDetail; uniform vec3 uCore;
        varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec2 vMark; varying float vAlong; varying vec3 vState; flat varying float vKind;
        void main() {
          vec3 tone = clamp(vColour, 0.0, 1.0);
          vec3 n = normalize(vNormalW);
          vec3 view = normalize(cameraPosition - vWorld);
          vec3 marks = texture2D(uDetail, vMark * 0.8 + vState.z).rgb;
          float safe = vState.x;
          float edge = 1.0 - clamp(dot(n, view), 0.0, 1.0);
          vec3 colour;
          if (vKind < 0.5) {
            // As the mountain wakes, its ground and its light turn pale. Then danger
            // is what stays dark: slate up to two thirds, ice only at the point.
            float day = smoothstep(0.35, 0.80, uProgress) * (1.0 - safe);
            vec3 albedo = mix(tone, tone * uCore * 1.05, safe) * (1.0 - marks.x * 0.24);
            albedo = mix(albedo, vec3(0.030, 0.042, 0.105) * (1.3 - marks.x * 0.6), day * (1.0 - smoothstep(0.66, 0.92, vAlong)));
            colour = pencilLight(albedo, n, view, marks);
            // The points are the lightest thing on the path, and brighter on the beat.
            float white = smoothstep(0.42 + 0.30 * day, 0.86 + 0.10 * day, vAlong);
            colour += mix(vec3(0.86, 0.95, 1.0), uCore * 0.7, safe) * white * (0.50 + 0.26 * uMoonBeat) * (1.0 - 0.6 * safe);
            colour += vec3(0.45, 0.68, 0.86) * pow(max(edge, 0.0), 2.2) * 0.5 * (1.0 - safe) * (1.0 - 0.8 * day);
          } else if (vKind < 1.5) {
            float rim = smoothstep(0.62, 0.86, vAlong) * (1.0 - smoothstep(0.94, 1.0, vAlong));
            colour = mix(vec3(0.020, 0.038, 0.056), mix(vec3(0.62, 0.80, 0.92), uCore, safe) * (0.42 + 0.2 * uMoonBeat), rim * 0.8);
          } else if (vKind < 2.5) {
            colour = pencilLight(tone * (1.0 - marks.x * 0.25), n, view, marks) + uCore * safe * 0.04;
          } else if (vKind < 3.5) {
            colour = pencilLight(tone * (0.72 - marks.x * 0.2), n, view, marks);
            vec3 seen = mirrored(vWorld, reflect(-view, n), 0.3) * (0.4 + tone * 0.7);
            float bar = abs(fract((vMark.x * 1.1 + vMark.y * 0.62) * 0.8 + vState.z) - 0.5);
            colour = mix(colour, seen, 0.42) + vec3(0.6) * (1.0 - smoothstep(0.055, 0.075, bar)) * 0.22;
            colour += mix(vec3(0.86, 0.95, 1.0), uCore * 0.5, safe) * smoothstep(0.62, 1.0, vAlong) * (0.30 + 0.24 * uMoonBeat);
          } else {
            // A slab one may stand on: calm, broad, lit where he has stepped.
            colour = pencilLight(tone * (0.94 - marks.x * 0.22), n, view, marks);
            vec3 seen = mirrored(vWorld, reflect(-view, n), 0.34);
            colour = mix(colour, seen, step(0.9, vAlong) * 0.34);
            colour += tone * 0.34 * step(vAlong, 0.1) * (1.0 - marks.x * 0.4);
            colour += uCore * (safe * (0.16 + 0.16 * uMoonBeat) + 0.03) * step(0.5, vAlong);
          }
          gl_FragColor = vec4(colour, 1.0);
        }`
    })
  );
  const ink = disposer.add(
    new ShaderMaterial({
      name: 'mountain-hazard-ink',
      side: BackSide,
      uniforms: { uInk: { value: new Color(palette.ink) }, uSwing: swing, uProgress: uniforms.uProgress },
      vertexShader: /* glsl */ `
        attribute vec3 aHull; uniform float uProgress;
        ${pose}
        void main() {
          mat4 place = modelMatrix * instanceMatrix;
          vec4 world = place * vec4(posed(position), 1.0);
          float away = distance(cameraPosition, world.xyz);
          world.xyz += normalize(mat3(place) * aHull) * (0.018 + away * 0.0013 + 0.014 * uProgress);
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: `uniform vec3 uInk; void main() { gl_FragColor = vec4(uInk, 1.0); }`
    })
  );
  return { body, ink };
};

/** Many copies of one drawing in two draws: its colours and its outline. */
const createPieces = ({ disposer }: Kit, world: World, geometry: BufferGeometry, materials: ReturnType<typeof createMaterials>, most: number) => {
  disposer.add(geometry);
  const state = new InstancedBufferAttribute(new Float32Array(most * 3), 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute('aState', state);
  const body = disposer.add(new InstancedMesh(geometry, materials.body, most));
  const ink = disposer.add(new InstancedMesh(geometry, materials.ink, most));
  body.instanceMatrix.setUsage(DynamicDrawUsage);
  ink.instanceMatrix = body.instanceMatrix;
  for (const mesh of [body, ink]) {
    mesh.frustumCulled = false;
    mesh.visible = false;
    world.ground.add(mesh);
  }
  let count = 0;
  return {
    begin() {
      count = 0;
    },
    add(matrix: Matrix4, safe: number, crumpled: number, phase: number) {
      if (count >= most) return;
      body.setMatrixAt(count, matrix);
      state.setXYZ(count, safe, crumpled, phase);
      count += 1;
    },
    end() {
      body.count = ink.count = count;
      body.visible = ink.visible = count > 0;
      if (count === 0) return;
      body.instanceMatrix.needsUpdate = true;
      state.needsUpdate = true;
    }
  };
};

interface Standing {
  id: number;
  kind: number;
  beat: number;
  place: Matrix4;
  phase: number;
  safe: number;
  crumpled: number;
  /** Still in the course; otherwise it is on its way out. */
  seen: boolean;
}

/** 0 fan, 1 saw, 2 mirror, 3 crown. The song has one thing overhead, and in this world it is the mirror. */
const kindOf = ({ form, variant, id }: CourseHazard) => (form === 'high' ? 3 - (id % 2) : variant === 1 ? 1 : 0);

export const createMountainHazards = (kit: Kit, world: World, own: MountainUniforms): HazardField => {
  const swing = { value: 0 };
  const materials = createMaterials(kit, own, swing);
  const kinds = [createFan(), createSaw(), createHangingMirror(), createHangingCrown()].map((shape) => createPieces(kit, world, shape, materials, PER_KIND));
  const slabs = createPieces(kit, world, createSlab(), materials, LEDGES * MOST_SLABS);

  const standing: Standing[] = Array.from({ length: PER_KIND * 4 }, () => ({
    id: 0, kind: 0, beat: 0, place: new Matrix4(), phase: 0, safe: 0, crumpled: 0, seen: false
  }));
  const ledges = Array.from({ length: LEDGES }, () => ({
    id: 0, from: 0, to: 0, height: 0, up: 1, seen: false, lit: new Float32Array(MOST_SLABS),
    /** Each slab lying on the ground, ready to be lifted. */
    places: Array.from({ length: MOST_SLABS }, () => new Matrix4())
  }));

  /** One helper does all the placing, so nothing is made while running. */
  const helper = new Object3D();
  helper.visible = false;
  world.ground.add(helper);
  const matrix = new Matrix4();
  const size = new Vector3();
  const lift = new Vector3();

  const placeHazards = ({ hazards, beatAngle }: CourseView, seconds: number, retreat: number, beats: number) => {
    for (const piece of standing) piece.seen = false;
    for (const hazard of hazards) {
      let piece = withId(standing, hazard.id);
      if (!piece) {
        piece = withId(standing, 0);
        if (!piece) continue;
        piece.id = hazard.id;
        piece.kind = kindOf(hazard);
        piece.beat = hazard.beat;
        piece.safe = 0;
        piece.crumpled = 0;
        piece.phase = (hazard.id * 0.37) % 1;
        world.placeOnTrack(helper, hazard.beat * beatAngle);
        // No two of the low ones stand the same way round.
        if (piece.kind < 2 && hazard.id % 2) helper.rotateY(Math.PI);
        helper.updateMatrix();
        piece.place.copy(helper.matrix);
      }
      piece.seen = true;
      piece.safe += ((hazard.state === 'cleared' ? 1 : 0) - piece.safe) * (1 - Math.exp(-seconds * 6));
      piece.crumpled += ((hazard.state === 'touched' ? 1 : 0) - piece.crumpled) * (1 - Math.exp(-seconds * 9));
    }
    for (const kind of kinds) kind.begin();
    for (const piece of standing) {
      if (!piece.id) continue;
      if (!piece.seen && (retreat === 0 || retreat >= 1)) {
        piece.id = 0;
        continue;
      }
      const sight = piece.kind < 2 ? LOW_SIGHT : HIGH_SIGHT;
      const ahead = (piece.beat - beats) * beatAngle;
      if (Math.abs(ahead) > sight) continue;
      // The ending sends them home, down into the ground.
      const home = clamp01(1 - retreat) * smoothstep(sight, sight - 0.1, Math.abs(ahead));
      // Once jumped it bows; if he ran into it, it breaks and lies down.
      const tall = piece.kind < 2 ? (1 - 0.22 * piece.safe) * (1 - 0.78 * piece.crumpled) : 1 + 0.12 * piece.safe;
      matrix.copy(piece.place).scale(size.set(0.6 + 0.4 * home, Math.max(0.001, home * tall), 0.6 + 0.4 * home));
      kinds[piece.kind].add(matrix, Math.max(piece.safe, retreat), piece.crumpled, piece.phase);
    }
    for (const kind of kinds) kind.end();
  };

  const placeLedges = ({ ledges: coming, beatAngle }: CourseView, seconds: number, retreat: number, beats: number) => {
    for (const piece of ledges) piece.seen = false;
    for (const ledge of coming) {
      let piece = withId(ledges, ledge.id);
      if (!piece) {
        piece = withId(ledges, 0);
        if (!piece) continue;
        piece.id = ledge.id;
        piece.from = ledge.from;
        piece.to = ledge.to;
        piece.height = ledge.height;
        piece.up = 1;
        piece.lit.fill(0);
        const count = slabsOf(piece.to - piece.from);
        const step = (piece.to - piece.from) / count;
        const long = step * beatAngle * (PLANET_RADIUS + piece.height) * 0.965;
        for (let i = 0; i < count; i += 1) {
          // Lying down, its top stays a finger above the ground.
          world.placeOnTrack(helper, (piece.from + step * (i + 0.5)) * beatAngle, LYING);
          helper.updateMatrix();
          // Every other one turned round, so that no two look alike side by side.
          const turned = i % 2 ? 1 : -1;
          piece.places[i].copy(helper.matrix).scale(size.set(long * turned, 1, 1.15 * turned));
        }
      }
      piece.seen = true;
      piece.up += ((ledge.state === 'folded' ? 0 : 1) - piece.up) * (1 - Math.exp(-seconds * 11));
      const count = slabsOf(piece.to - piece.from);
      const step = (piece.to - piece.from) / count;
      // Each slab he runs over keeps the light of his step.
      for (let i = 0; i < count; i += 1) {
        const stepped = ledge.state === 'mounted' && beats > piece.from + step * i;
        if (stepped) piece.lit[i] += (1 - piece.lit[i]) * (1 - Math.exp(-seconds * 9));
      }
    }
    slabs.begin();
    for (const piece of ledges) {
      if (!piece.id) continue;
      if (!piece.seen && (retreat === 0 || retreat >= 1)) {
        piece.id = 0;
        continue;
      }
      const count = slabsOf(piece.to - piece.from);
      const step = (piece.to - piece.from) / count;
      const up = piece.up * clamp01(1 - retreat);
      for (let i = 0; i < count; i += 1) {
        const beat = piece.from + step * (i + 0.5);
        if (Math.abs(beat - beats) * beatAngle > LOW_SIGHT + 0.1) continue;
        matrix.copy(piece.places[i]);
        lift.setFromMatrixColumn(matrix, 1).multiplyScalar((piece.height - LYING) * up);
        matrix.setPosition(lift.x + matrix.elements[12], lift.y + matrix.elements[13], lift.z + matrix.elements[14]);
        slabs.add(matrix, piece.lit[i], 0, (i * 0.31) % 1);
      }
    }
    slabs.end();
  };

  return {
    update(course, seconds, retreat, beats, calm) {
      // One slow swing in two bars of three.
      swing.value = calm ? 0 : Math.sin((beats / 6) * Math.PI * 2) * 0.05;
      placeHazards(course, seconds, retreat, beats);
      placeLedges(course, seconds, retreat, beats);
    }
  };
};

/** The piece that draws this one; 0 finds a free piece. */
const withId = <T extends { id: number }>(pieces: readonly T[], id: number) => {
  for (const piece of pieces) if (piece.id === id) return piece;
  return null;
};
const slabsOf = (length: number) => Math.min(MOST_SLABS, Math.max(2, Math.round(length / SLAB_BEATS)));
