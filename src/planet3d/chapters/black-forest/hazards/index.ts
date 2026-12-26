import { Color, Matrix4, Object3D, ShaderMaterial } from 'three';
import type { CourseHazard, CourseLedge, CourseView, HazardField, Kit, World } from '../../../contracts';
import { PLANET_RADIUS } from '../../../content/worldConfig';
import { lightingGlsl } from '../../../render/inkMaterials';
import { createFlock } from '../flock';
import { createForestInk, createForestMaterial, createForestUniforms, GLOW, placeGlsl } from '../forestMaterial';
import { createBramble, createHanging, createKnot, createScar, createStepCap, STEP_REACH } from '../thorns';
import { wrapAngle } from '../treePose';
import type { ForestWorld } from '../world';

/**
 * Thorns with embers in their tips, a branch that hangs them over the path, and
 * a row of broad mushrooms to run on. The embers glow a little on every beat;
 * once a thorn is passed its ember cools to the teal of the forest.
 */
type Shape = 'bramble' | 'knot' | 'hanging';
const SHAPES: readonly Shape[] = ['bramble', 'knot', 'hanging'];
const shapeOf = (hazard: CourseHazard): Shape => (hazard.form === 'high' ? 'hanging' : hazard.variant === 1 ? 'knot' : 'bramble');

const POOL = 10;
const LEDGES = 3;
const CAPS = 9;

export const createHazards = (kit: Kit, world: World): HazardField => {
  const { uniforms, disposer } = kit;
  const forest = createForestUniforms();

  // In the shader, from top to bottom:
  // - Only what narrows to a point burns; the drawing keeps the edge ragged.
  // - A warm rim against the blue night: it is seen long before it is met.
  const body = disposer.add(
    new ShaderMaterial({
      name: 'forest-thorns',
      vertexColors: true,
      uniforms: { ...uniforms, ...forest, uTip: { value: new Color('#ff6236') }, uCool: { value: new Color(GLOW) } },
      vertexShader: /* glsl */ `
        ${placeGlsl('thorn')}
        attribute vec2 aMark; attribute float aGlow;
        varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec2 vMark; varying float vAlong; varying float vCool;
        void main() {
          mat4 place = modelMatrix * instanceMatrix;
          vec4 world = place * vec4(moved(position), 1.0);
          vWorld = world.xyz; vColour = color; vMark = aMark; vAlong = aAlong * aGlow; vCool = aTrait.y;
          vNormalW = normalize(mat3(place) * normal);
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */ `
        ${lightingGlsl}
        uniform sampler2D uDetail; uniform vec3 uTip; uniform vec3 uCool;
        varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec2 vMark; varying float vAlong; varying float vCool;
        void main() {
          vec3 n = normalize(vNormalW);
          vec3 view = normalize(cameraPosition - vWorld);
          vec3 marks = texture2D(uDetail, vMark * 0.8).rgb;
          float heat = smoothstep(0.56, 0.96, vAlong + (marks.x - 0.3) * 0.25);
          vec3 tip = mix(uTip, uCool * 0.62, vCool);
          vec3 albedo = mix(vColour, tip, heat) * (1.08 - marks.x * 0.42);
          vec3 colour = mix(pencilLight(albedo, n, view, marks), albedo, 0.18);
          float edge = 1.0 - clamp(dot(n, view), 0.0, 1.0);
          colour += mix(vec3(0.46, 0.17, 0.13), uCool * 0.22, vCool) * edge * edge * edge * 0.8;
          colour += tip * heat * mix(0.55 + 0.35 * uPulse, 0.30, vCool);
          gl_FragColor = vec4(colour, 1.0);
        }`
    })
  );
  const ink = disposer.add(createForestInk(uniforms, forest, 'thorn', 0.02));

  const flocks = {
    bramble: createFlock(world.ground, disposer, createBramble().build(), POOL, body, ink),
    knot: createFlock(world.ground, disposer, createKnot().build(), POOL, body, ink),
    hanging: createFlock(world.ground, disposer, createHanging().build(), POOL, body, ink)
  } as const;

  const scars = createFlock(
    world.ground,
    disposer,
    { body: createScar().build().body },
    POOL,
    // Points outwards, like a hole that something broke open.
    // Multisampling reads the varyings outside the triangle, so the alpha is held in 0..1.
    // The tiny offset keeps `atan` off (0, 0) in the middle of the hole.
    disposer.add(
      new ShaderMaterial({
        name: 'forest-scar',
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -10,
        uniforms: { uPulse: uniforms.uPulse, uPatina: uniforms.uPatina, uCool: { value: new Color(GLOW) } },
        vertexShader: /* glsl */ `
          attribute vec2 aMark; attribute vec4 aTrait; varying vec2 vAt; varying vec4 vTrait;
          void main() { vAt = aMark; vTrait = aTrait; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uPulse; uniform sampler2D uPatina; uniform vec3 uCool; varying vec2 vAt; varying vec4 vTrait;
          void main() {
            float r = length(vAt);
            float torn = texture2D(uPatina, vAt * 0.9 + vTrait.z).r - 0.5;
            float turn = atan(vAt.y, vAt.x + 0.000001);
            float teeth = abs(fract(turn * 1.7508 + torn) - 0.5) * 0.5;
            float shape = r + torn * 0.5 + teeth * 0.34;
            vec3 ember = mix(vec3(1.0, 0.27, 0.10), uCool * 0.55, vTrait.y) * (0.55 + 0.30 * uPulse * (1.0 - vTrait.y));
            float rim = smoothstep(0.52, 0.72, shape) * (1.0 - smoothstep(0.76, 0.92, shape));
            float inside = 1.0 - smoothstep(0.78, 0.92, shape);
            gl_FragColor = vec4(mix(vec3(0.020, 0.010, 0.016), ember, rim), clamp(inside * vTrait.x * mix(0.94, 0.5, vTrait.w), 0.0, 1.0));
          }`
      })
    ),
    null
  );
  for (const mesh of scars.meshes) mesh.renderOrder = 2;

  const caps = createFlock(
    world.ground,
    disposer,
    createStepCap().build(),
    LEDGES * CAPS,
    disposer.add(createForestMaterial(uniforms, forest, 'plant', 0.8)),
    disposer.add(createForestInk(uniforms, forest, 'plant', 0.018))
  );

  /** A hazard as it is drawn; it outlives the course entry while it goes home. */
  const pieces = Array.from({ length: POOL }, () => ({ id: 0, shape: 'bramble' as Shape, angle: 0, cool: 0, crushed: 0 }));
  type Piece = (typeof pieces)[number];
  const rows = Array.from({ length: LEDGES }, () => ({ id: 0, from: 0, to: 0, height: 0, up: 1, glow: new Float32Array(CAPS) }));

  // `placeOnTrack` wants an object: this one only lends its place.
  const seat = new Object3D();
  const place = new Matrix4();
  const turned = new Matrix4();
  const put = (angle: number, height: number, turn: number, size: number) => {
    world.placeOnTrack(seat, angle, height);
    seat.updateMatrix();
    place.multiplyMatrices(seat.matrix, turned.makeRotationY(turn));
    // Size of the three axes; the place stays where it is.
    const { elements } = place;
    for (let i = 0; i < 12; i += 1) elements[i] *= size;
    return place;
  };
  const near = (angle: number) => {
    const ahead = wrapAngle(angle - world.travel - world.spin);
    return ahead > -1.1 && ahead < 1.9;
  };

  const takeHazards = ({ hazards, beatAngle }: CourseView) => {
    for (const hazard of hazards) {
      let free: Piece | null = null;
      let known = false;
      for (const piece of pieces) {
        if (piece.id === hazard.id) known = true;
        else if (piece.id === 0 && !free) free = piece;
      }
      if (known || !free) continue;
      free.id = hazard.id;
      free.shape = shapeOf(hazard);
      free.angle = hazard.beat * beatAngle;
      free.cool = 0;
      free.crushed = 0;
    }
  };
  const stateOf = (list: ReadonlyArray<CourseHazard | CourseLedge>, id: number) => {
    for (const entry of list) if (entry.id === id) return entry.state;
    return null;
  };

  return {
    update(course, seconds, retreat, _beats, calm) {
      forest.uMotion.value = calm ? 0 : 1;
      if ('endAt' in world) (world as ForestWorld).endAt(course.end * course.beatAngle);
      const rise = 1 - retreat;
      const quick = 1 - Math.exp(-seconds * 9);

      takeHazards(course);
      for (const shape of SHAPES) flocks[shape].begin();
      scars.begin();
      for (const piece of pieces) {
        if (!piece.id) continue;
        const state = stateOf(course.hazards, piece.id);
        if (!state && (retreat === 0 || retreat >= 1)) {
          piece.id = 0;
          continue;
        }
        if (state === 'cleared' || !state) piece.cool += (1 - piece.cool) * quick;
        if (state === 'touched' && piece.shape !== 'hanging') piece.crushed += (1 - piece.crushed) * quick;
        if (!near(piece.angle)) continue;
        const phase = (piece.id * 0.37) % 1;
        const high = piece.shape === 'hanging';
        // The low ones stand each its own way; the branch always comes from the far side.
        const turn = high ? 0 : piece.shape === 'knot' ? (piece.id % 2) * Math.PI : phase * 0.9 - 0.45;
        flocks[piece.shape].push(put(piece.angle, 0, turn, 1), rise, piece.cool, phase, piece.crushed);
        if (!high) scars.push(put(piece.angle, 0, phase * 6, piece.shape === 'knot' ? 1.12 : 0.98), rise, piece.cool, phase, piece.crushed);
      }
      for (const shape of SHAPES) flocks[shape].end();
      scars.end();

      for (const ledge of course.ledges) {
        let free = null as (typeof rows)[number] | null;
        let known = false;
        for (const row of rows) {
          if (row.id === ledge.id) known = true;
          else if (row.id === 0 && !free) free = row;
        }
        if (known || !free) continue;
        free.id = ledge.id;
        free.from = ledge.from * course.beatAngle;
        free.to = ledge.to * course.beatAngle;
        free.height = ledge.height;
        free.up = 1;
        free.glow.fill(0);
      }
      caps.begin();
      for (const row of rows) {
        if (!row.id) continue;
        const state = stateOf(course.ledges, row.id);
        if (!state && (retreat === 0 || retreat >= 1)) {
          row.id = 0;
          continue;
        }
        row.up += ((state === 'folded' ? 0 : 1) - row.up) * (1 - Math.exp(-seconds * 11));
        const length = (row.to - row.from) * (PLANET_RADIUS + row.height);
        const count = Math.min(CAPS, Math.max(2, Math.round(length / (STEP_REACH * 1.72))));
        const step = (row.to - row.from) / count;
        for (let index = 0; index < count; index += 1) {
          const angle = row.from + step * (index + 0.5);
          // The one he stands on lights up, and keeps a little of it.
          const under = state === 'mounted' && Math.abs(world.travel - angle) < step * 0.55 ? 1 : 0;
          row.glow[index] += (Math.max(under, row.glow[index] > 0.5 ? 0.45 : 0) - row.glow[index]) * (1 - Math.exp(-seconds * (under ? 14 : 2)));
          if (!near(angle)) continue;
          const size = (step * (PLANET_RADIUS + row.height)) / (STEP_REACH * 1.93);
          // Each breathes a hair apart from the next, but the tops stay level.
          const up = row.up * rise;
          caps.push(put(angle, row.height * up - (1 - up) * 0.5, index * 2.1, size), 1, 0, (index * 0.31) % 1, row.glow[index]);
        }
      }
      caps.end();
    }
  };
};
