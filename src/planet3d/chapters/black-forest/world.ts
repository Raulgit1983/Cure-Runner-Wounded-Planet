import { AdditiveBlending, BackSide, Group, IcosahedronGeometry, Matrix4, Mesh, Quaternion, ShaderMaterial, Sphere, Vector3, type Object3D, type PerspectiveCamera } from 'three';
import type { Direction, Kit, World } from '../../contracts';
import { PLANET_RADIUS } from '../../content/worldConfig';
import { clamp01, createRandom, smoothstep } from '../../core/random';
import { trackPose } from '../../core/trackSpace';
import { standOnTrack } from '../../world/standOnTrack';
import { createSight } from '../../camera/sight';
import { windowed } from '../../render/arcWindow';
import { createMoodBlender, WAVE_SLOTS } from '../../render/worldUniforms';
import { pickSite, type GardenSite } from '../../world/gardenPlan';
import { lightForProgress } from '../../world/planetLayout';
import { songs } from '../../scores/songs';
import { createForestAir } from './air';
import { createEyeGeometry, createEyeMaterial } from './eyes';
import { createFlock, type Flock } from './flock';
import { createForestInk, createForestMaterial, createForestUniforms, type ForestKind } from './forestMaterial';
import { createForestSky } from './forestSky';
import { createGroundGeometry, createGroundMaterial, createThreadGeometry, createThreadMaterial, heightAt } from './ground';
import { createForestPlan, directionOf, shiftForGoal, type Spot, type TreeKind } from './plan';
import { moods } from './skin';
import { poseTree, wrapAngle } from './treePose';
import { createEyeTree, createGreatTree, createMushroomTree, type TreeShape } from './trees';
import { BULB, createGlade, createLantern, createLeaf, createRoot, createSpears, createSprout } from './undergrowth';
import { breathing, createYawn, longYawn, springy } from './yawns';
import type { ToyBuilder } from '../../render/toy';

/** The forest knows where the run ends, so a great tree waits there. */
export interface ForestWorld extends World {
  /** Track angle of the last bar line. */
  endAt(angle: number): void;
}

/**
 * Where the great tree that yawns at the end stands, from the last bar line. In
 * the shot of the whole world that is up on the left, facing us; the next great
 * tree is then the one waiting on the horizon while he arrives. Between the two
 * there is only sky behind what he finds: no eye tree looks through the ring.
 */
const GOAL_AHEAD = -1.13;
/** Radians ahead at which a great tree notices him: early, so its yawn is whole while its mouth is in the picture. */
const MEETING = 0.83;
const WAVE_SPEED = 1.5;
/** How far the small plants stretch towards the top of the picture, 0..1, and the small trees, which show their trunk. */
const LIFT = 0.62;
const LIFT_TREE = 0.84;
const TREE_KINDS: readonly TreeKind[] = ['great', 'eye', 'mushroom'];
const DEGREE = Math.PI / 180;
/** The valleys of the forest, a little more than their depth. */
const SINKS = 0.1;
/** Farther than this from the centre, the camera sees no outlines on small plants. */
const INKED_WITHIN = PLANET_RADIUS * 2.55;

/** A thing on the ground: its place for good, and what it takes to know if it is seen. */
interface Grown {
  place: Matrix4;
  direction: Direction;
  /** The ball around it, on the ground. */
  ball: Sphere;
  phase: number;
}

export const createForestWorld = (kit: Kit): ForestWorld => {
  const { uniforms, disposer } = kit;
  const forest = createForestUniforms();
  const plan = createForestPlan();
  const secondsPerBeat = 60 / songs['black-forest'].bpm;
  const applyMood = createMoodBlender(uniforms, moods);

  const node = new Group();
  const ground = new Group();
  const sky = createForestSky(uniforms, disposer);
  const air = createForestAir(uniforms, disposer);

  // ------------------------------------------------------------------ earth
  const earthGeometry = disposer.add(createGroundGeometry());
  const earth = new Mesh(earthGeometry, disposer.add(createGroundMaterial(uniforms, forest)));
  const earthArc = windowed(earthGeometry);
  earth.frustumCulled = false;
  earth.renderOrder = -2;
  const halo = new Mesh(
    disposer.add(new IcosahedronGeometry(PLANET_RADIUS * 1.22, 4)),
    disposer.add(
      new ShaderMaterial({
        name: 'forest-air',
        side: BackSide,
        depthTest: false,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uAtmosphere: uniforms.uAtmosphere, uProgress: uniforms.uProgress, uPulse: uniforms.uPulse },
        vertexShader: `
          varying vec3 vWorld;
          void main() { vWorld = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uAtmosphere; uniform float uProgress; uniform float uPulse; varying vec3 vWorld;
          void main() {
            vec3 ray = normalize(vWorld - cameraPosition);
            float closest = length(cross(cameraPosition, ray)) / ${PLANET_RADIUS.toFixed(1)};
            float shell = clamp((1.20 - closest) / 0.20, 0.0, 1.0);
            gl_FragColor = vec4(uAtmosphere * pow(shell, 2.8) * (0.20 + 0.20 * uProgress + 0.03 * uPulse), 1.0);
          }`
      })
    )
  );
  halo.renderOrder = -5;
  halo.frustumCulled = false;
  ground.add(earth);
  node.add(sky.node, halo, ground, air.node);

  // ----------------------------------------------------------------- growth
  const toyFlock = (parent: Group, builder: ToyBuilder, kind: ForestKind, capacity: number, thickness: number, marks: number) =>
    createFlock(
      parent,
      disposer,
      builder.build(),
      capacity,
      disposer.add(createForestMaterial(uniforms, forest, kind, marks)),
      thickness > 0 ? disposer.add(createForestInk(uniforms, forest, kind, thickness)) : null
    );
  const growOn = (spot: Spot, middle: number, reach: number, facing: 'camera' | 'free', depth = 0.02): Grown => {
    const direction = directionOf(spot);
    const up = new Vector3().fromArray(direction);
    const forward = new Vector3(Math.cos(spot.angle), -Math.sin(spot.angle), 0);
    const lateral = new Vector3(0, 0, 1).addScaledVector(up, -up.z).normalize();
    // Faces look to where the running camera is: behind him and to the side.
    const yaw = facing === 'camera' ? -0.82 + spot.turn * 0.4 : spot.turn;
    const z = lateral.multiplyScalar(Math.cos(yaw)).addScaledVector(forward, Math.sin(yaw)).normalize();
    const x = new Vector3().crossVectors(up, z).normalize();
    const radius = PLANET_RADIUS + heightAt(spot.angle, spot.latitude) - depth;
    const place = new Matrix4()
      .makeBasis(x, up, z.crossVectors(x, up))
      .scale(new Vector3().setScalar(spot.size))
      .setPosition(up.x * radius, up.y * radius, up.z * radius);
    const ball = new Sphere(up.clone().multiplyScalar(PLANET_RADIUS + middle * spot.size), reach * spot.size);
    return { place, direction, ball, phase: spot.phase };
  };

  const glades = plan.glades.map((spot) => growOn(spot, 0.2, 1.55, 'camera'));
  const sprouts = plan.sprouts.map((spot) => ({ ...growOn(spot, 0.45, 0.75, 'camera'), kind: spot.kind }));
  const spears = plan.spears.map((spot) => growOn(spot, 0.7, 1, 'free'));
  const roots = plan.roots.map((spot) => growOn(spot, 0, 2.6, 'free', 0.05));
  const leaves = plan.leaves.map((spot) => growOn(spot, 0, 0.3, 'free', 0));

  const threads = createFlock(ground, disposer, { body: createThreadGeometry() }, glades.length, disposer.add(createThreadMaterial(uniforms)), null);
  for (const mesh of threads.meshes) mesh.renderOrder = -1;
  const groves = toyFlock(ground, createGlade(), 'plant', glades.length, 0.014, 0.9);
  const bulbs = toyFlock(ground, createSprout(), 'plant', sprouts.length, 0.014, 0.9);
  const lanterns = toyFlock(ground, createLantern(), 'plant', sprouts.length, 0.014, 0.9);
  const grass = toyFlock(ground, createSpears(), 'spear', spears.length, 0.014, 0.7);
  const rootFlock = toyFlock(ground, createRoot(), 'still', roots.length, 0.018, 0.7);
  const leafFlock = toyFlock(ground, createLeaf(), 'still', leaves.length, 0, 0.9);
  const small = [groves, bulbs, lanterns, grass, rootFlock];

  // ------------------------------------------------------------------ trees
  const shapes: Record<TreeKind, TreeShape> = { great: createGreatTree(), eye: createEyeTree(), mushroom: createMushroomTree() };
  const flocks = {} as Record<TreeKind, Flock>;
  for (const kind of TREE_KINDS) {
    flocks[kind] = toyFlock(node, shapes[kind].builder, 'tree', plan.trees.filter((tree) => tree.kind === kind).length, shapes[kind].ink, 0.34);
  }
  /** Light that opens the eye nearest to it: a glade within sight of the path. */
  const gladeNear = (angle: number) => {
    let best = 0;
    let closest = Infinity;
    plan.glades.forEach((glade, index) => {
      if (Math.abs(glade.latitude) > 45 * DEGREE) return;
      const away = Math.abs(wrapAngle(glade.angle - angle));
      if (away < closest) [closest, best] = [away, index];
    });
    return best;
  };
  const yawnRandom = createRandom(505);
  const trees = plan.trees.map((spot) => {
    const shape = shapes[spot.kind];
    return {
      spot,
      shape,
      flock: flocks[spot.kind],
      place: new Matrix4(),
      shift: 0,
      /** Which light each of its eyes waits for. */
      waits: shape.eyes.map(() => 0),
      yawn: shape.mouth ? createYawn(yawnRandom) : null,
      seen: false,
      ahead: 0
    };
  });
  type Tree = (typeof trees)[number];
  const settle = (tree: Tree, shift: number) => {
    tree.shift = shift;
    tree.waits.forEach((_, index) => {
      tree.waits[index] = gladeNear(tree.spot.angle + shift - 0.1 + (index - 2) * 0.12);
    });
  };
  let wantedShift = 0;
  let aimed = false;

  // ------------------------------------------------------------------- eyes
  const eyeCount = sprouts.length + trees.reduce((sum, tree) => sum + tree.shape.eyes.length, 0);
  const eyes = createFlock(node, disposer, { body: createEyeGeometry() }, eyeCount, disposer.add(createEyeMaterial(uniforms, forest)), null);
  const eyeSeats = TREE_KINDS.reduce(
    (made, kind) => {
      made[kind] = shapes[kind].eyes.map(({ at, size, tilt, out }) =>
        new Matrix4().compose(
          at,
          new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), out ?? new Vector3(0, 0, 1)).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), tilt)),
          // The great one is a long almond, as he drew it; the small ones lie flat.
          kind === 'eye' ? new Vector3(size * 1.22, size, size) : new Vector3(size * 1.25, size, size * 0.6)
        )
      );
      return made;
    },
    {} as Record<TreeKind, Matrix4[]>
  );

  // ----------------------------------------------------------------- lights
  const count = glades.length;
  const lights = uniforms.uLight.value;
  const targets = new Float32Array(count);
  const order = plan.glades
    .map((spot, light) => ({ light, order: Math.abs(spot.latitude) / DEGREE + spot.phase * 9 }))
    .sort((a, b) => a.order - b.order)
    .map(({ light }) => light);
  let awake = 0;
  const measure = () => {
    let sum = 0;
    for (let i = 0; i < count; i += 1) sum += lights[i];
    awake = sum / count;
    uniforms.uProgress.value = awake;
  };

  // ---------------------------------------------------------------- answers
  const sites: GardenSite[] = plan.sprouts.map((spot, index) => ({
    angle: spot.angle,
    latitude: spot.latitude / DEGREE,
    direction: [...sprouts[index].direction] as [number, number, number],
    size: spot.size,
    kind: spot.kind,
    turn: 1
  }));
  const open = new Float32Array(sites.length);
  const speed = new Float32Array(sites.length);
  const nod = new Float32Array(sites.length);
  const wanted = new Uint8Array(sites.length);
  const claimed = new Uint8Array(sites.length);

  const waveAges = new Float32Array(WAVE_SLOTS).fill(-1);
  const wavePowers = new Float32Array(WAVE_SLOTS);
  let nextWave = 0;
  let travel = 0;
  let spin = 0;
  let detail: 0 | 1 | 2 = 0;

  const sight = createSight(SINKS);
  /** The same, for what turns with the ground: the eye is turned once instead of every plant. */
  const sightOnGround = createSight(SINKS);
  const ball = new Sphere();
  const matrix = new Matrix4();
  const droop = new Matrix4();
  const eyePlace = new Matrix4();
  const hero = new Vector3(0, PLANET_RADIUS + 1, 0);
  const tall = new Vector3();
  const lifted = new Vector3();
  let cos = 1;
  let sin = 0;

  const placeTrees = (frameBeats: number, calm: boolean, away: number, finale: number, camera: Vector3) => {
    for (const kind of TREE_KINDS) flocks[kind].begin();
    let warm = 0;
    let goal: Tree | null = null;
    for (const tree of trees) {
      const { spot, shape } = tree;
      const before = tree.ahead;
      tree.ahead = wrapAngle(spot.angle + tree.shift - travel - spin);
      if (tree.ahead < MEETING && before >= MEETING && before - tree.ahead < 1) tree.yawn?.meet();
      if (shape.mouth && (!goal || Math.abs(tree.ahead - GOAL_AHEAD) < Math.abs(goal.ahead - GOAL_AHEAD))) goal = tree;
    }
    for (const tree of trees) {
      const { spot, shape, place } = tree;
      poseTree(place, tree.ahead, spot.latitude, spot.size, spot.turn, camera, away, 0.25, spot.kind === 'great');
      const e = place.elements;
      const middle = shape.middle;
      ball.center.set(e[12] + e[4] * middle, e[13] + e[5] * middle, e[14] + e[6] * middle);
      ball.radius = shape.reach * spot.size;
      tree.seen = (away > 0 || Math.abs(tree.ahead) < 1.75) && sight.sees(ball);
      // It moves to where the end needs it only while nobody can see it.
      if (!tree.seen && tree.shift !== wantedShift) settle(tree, wantedShift);
      if (!tree.seen) continue;
      const breath = calm ? 0 : breathing(frameBeats, spot.phase);
      const around = 0.4 * lights[tree.waits[0]] + 0.6 * awake;
      let mouth = 0;
      if (tree.yawn && shape.mouth) {
        mouth = finale >= 0 ? (tree === goal ? longYawn(finale, calm) : 0) : tree.yawn.open;
        const warmth = mouth * (finale >= 0 ? 1.3 : 0.9);
        if (warmth > warm || (warm === 0 && tree.yawn.breath >= 0 && finale < 0) || (finale >= 0 && tree === goal)) {
          warm = warmth;
          air.mouth.copy(shape.mouth).applyMatrix4(place);
          air.breath = finale >= 0 ? -1 : tree.yawn.breath;
        }
      }
      tree.flock.push(place, mouth, breath, around, spot.phase);
      const seats = eyeSeats[spot.kind];
      for (let i = 0; i < seats.length; i += 1) {
        const light = smoothstep(0.15, 0.9, lights[tree.waits[i]]);
        const great = shape.eyes[i].kind === 0;
        const lids = great ? 0.44 + 0.56 * Math.max(light, smoothstep(0.35, 0.6, awake)) : Math.max(light, smoothstep(0.75, 1, awake));
        eyes.push(eyePlace.multiplyMatrices(place, seats[i]), lids, great ? 0 : 1, spot.phase + i * 0.23, around);
      }
    }
    for (const kind of TREE_KINDS) flocks[kind].end();
    forest.uWarm.value.set(air.mouth.x, air.mouth.y, air.mouth.z, warm);
  };

  /**
   * Seen from above a small tree is only its crown, so the small ones stretch a
   * little towards the top of the picture, as plants do towards the light.
   */
  const stretch = (from: Matrix4, lift: number) => {
    const e = matrix.copy(from).elements;
    const long = tall.set(e[4], e[5], e[6]).length();
    tall.multiplyScalar((1 - lift) / long).addScaledVector(lifted, lift).setLength(long).toArray(e, 4);
    return matrix;
  };

  const placeGrowth = (pulse: number, away: number, { matrixWorld, position }: PerspectiveCamera) => {
    // The top of the picture, as the turning ground sees it.
    lifted.setFromMatrixColumn(matrixWorld, 1);
    lifted.set(lifted.x * cos + lifted.y * sin, lifted.y * cos - lifted.x * sin, lifted.z);
    const lift = LIFT * (1 - away);
    const liftTree = LIFT_TREE * (1 - away);
    // From far away their outlines would only be noise.
    const near = position.length() < INKED_WITHIN;
    for (const flock of small) flock.setInk(detail < 1 && near);
    for (const flock of small) flock.begin();
    threads.begin();
    leafFlock.begin();
    for (let i = 0; i < glades.length; i += 1) {
      const glade = glades[i];
      if (!sightOnGround.sees(glade.ball)) continue;
      const light = lights[i];
      groves.push(stretch(glade.place, liftTree), springy(light), 0, glade.phase, 0);
      if (light > 0.01) threads.push(glade.place, light, glade.phase, 0, 0);
    }
    for (let i = 0; i < sprouts.length; i += 1) {
      const sprout = sprouts[i];
      if (!sightOnGround.sees(sprout.ball)) continue;
      const wide = Math.max(0, open[i]);
      // Asleep it hangs its head; it lifts it when it wakes.
      stretch(sprout.place, lift).multiply(droop.makeRotationX((1 - Math.min(1.2, wide)) * 0.24));
      (sprout.kind === 0 ? bulbs : lanterns).push(matrix, wide, nod[i], sprout.phase, 0);
      if (sprout.kind === 0) {
        const tall = (0.55 + 0.45 * wide) * (1 + 0.1 * nod[i]);
        const size = BULB.size * (0.72 + 0.28 * wide);
        matrix.multiply(droop.makeTranslation(0, BULB.y * tall, 0.015)).multiply(droop.makeScale(size, size, size));
        eyes.push(eyePlace.multiplyMatrices(ground.matrix, matrix), smoothstep(0.25, 1, wide), 2, sprout.phase, wide);
      }
    }
    const every = detail === 2 || kit.detail === 'light' ? 2 : 1;
    for (let i = 0; i < spears.length; i += every) {
      if (sightOnGround.sees(spears[i].ball)) grass.push(spears[i].place, spears[i].phase, awake * (0.8 + 0.2 * pulse), 0, 0);
    }
    for (const root of roots) if (sightOnGround.sees(root.ball)) rootFlock.push(root.place, awake, 0, 0, 0);
    if (detail < 2) for (const leaf of leaves) if (sightOnGround.sees(leaf.ball)) leafFlock.push(leaf.place, awake, 0, 0, 0);
    for (const flock of small) flock.end();
    threads.end();
    leafFlock.end();
  };

  const world: ForestWorld = {
    node,
    ground,
    lights: glades.map(({ direction }) => direction),
    heart: plan.heart,
    moods,
    answers: {
      sites,
      claim(from) {
        const found = pickSite(sites, (index) => claimed[index] === 1, from);
        if (!found) return null;
        claimed[found.index] = 1;
        return found.index;
      },
      wake(index) {
        nod[index] = wanted[index] ? 1 : 0.6;
        wanted[index] = 1;
        claimed[index] = 1;
      },
      wakeAll() {
        wanted.fill(1);
        claimed.fill(1);
      },
      sleep() {
        wanted.fill(0);
        claimed.fill(0);
        for (const tree of trees) tree.yawn?.rest();
      }
    },
    endAt(angle) {
      // Before the first run there is no last bar line yet.
      if (!Number.isFinite(angle)) return;
      const shift = shiftForGoal(plan.trees, angle + GOAL_AHEAD);
      if (Math.abs(shift - wantedShift) < 1e-6 && aimed) return;
      wantedShift = shift;
      if (!aimed) for (const tree of trees) settle(tree, shift);
      aimed = true;
    },
    get travel() {
      return travel;
    },
    set travel(value) {
      travel = value;
      ground.rotation.z = (value + spin) % (Math.PI * 2);
    },
    get spin() {
      return spin;
    },
    set spin(value) {
      spin = value;
    },
    get awake() {
      return awake;
    },
    setLight(index, value, immediate = false) {
      targets[index] = clamp01(value);
      if (immediate) {
        lights[index] = targets[index];
        measure();
      }
    },
    setProgress(progress, immediate = false) {
      order.forEach((light, rank) => {
        targets[light] = lightForProgress(rank, count, clamp01(progress));
      });
      if (immediate) for (let i = 0; i < count; i += 1) lights[i] = targets[i];
      measure();
    },
    emitWave(angle, lateral = 0, power = 1) {
      const slot = nextWave;
      nextWave = (nextWave + 1) % WAVE_SLOTS;
      const { up } = trackPose(angle, 0, lateral);
      uniforms.uWave.value[slot].set(up[0], up[1], up[2], 0);
      waveAges[slot] = 0;
      wavePowers[slot] = power;
    },
    placeOnTrack(object: Object3D, angle, height = 0, lateral = 0) {
      standOnTrack(object, angle, height, lateral);
      if (object.parent !== ground) ground.add(object);
    },
    update(seconds) {
      const wake = 1 - Math.exp(-seconds * 6);
      const fade = 1 - Math.exp(-seconds * 2.6);
      for (let i = 0; i < count; i += 1) lights[i] += (targets[i] - lights[i]) * (targets[i] > lights[i] ? wake : fade);
      measure();
      for (let i = 0; i < sites.length; i += 1) {
        speed[i] += ((wanted[i] - open[i]) * 120 - speed[i] * 12) * seconds;
        open[i] = Math.max(0, open[i] + speed[i] * seconds);
        nod[i] *= Math.exp(-seconds * 3.2);
      }
      for (let slot = 0; slot < WAVE_SLOTS; slot += 1) {
        if (waveAges[slot] < 0) continue;
        waveAges[slot] += seconds;
        const life = Math.max(0, 1 - waveAges[slot] / 1.5);
        uniforms.uWave.value[slot].w = waveAges[slot] * WAVE_SPEED;
        uniforms.uWavePower.value[slot] = wavePowers[slot] * life * life;
        if (life === 0) waveAges[slot] = -1;
      }
    },
    place({ time, seconds, pulse, calm, particles, heroHeight, beats, cues, rig }) {
      const { camera, away } = rig;
      applyMood(awake);
      uniforms.uFillSky.value.multiplyScalar(1 + away * 0.5);
      uniforms.uFillGround.value.multiplyScalar(1 + away * 0.5);
      ground.rotation.z = (travel + spin) % (Math.PI * 2);
      ground.updateMatrix();
      cos = Math.cos(ground.rotation.z);
      sin = Math.sin(ground.rotation.z);
      const ease = 1 - Math.exp(-seconds * 6);
      hero.y += (PLANET_RADIUS + 0.95 + heroHeight - hero.y) * ease;
      forest.uHero.value.copy(hero);
      forest.uLean.value += (clamp01((cues.inARow - 3) / 9) - forest.uLean.value) * (1 - Math.exp(-seconds * 1.6));
      forest.uMotion.value = calm ? 0.25 : 1;
      forest.uFog.value = 1 - away;
      if (seconds > 0) {
        const hazardIn = cues.hazardIn * secondsPerBeat;
        for (const tree of trees) tree.yawn?.update(seconds, hazardIn, calm || cues.finale >= 0);
      }
      sight.aim(camera);
      sightOnGround.aim(camera, ground.matrix);
      sky.away = away;
      sky.dark = smoothstep(6.8, 9.6, cues.finale);
      sky.update(camera, travel, calm);
      eyes.begin();
      air.breath = -1;
      placeTrees(beats, calm, away, cues.finale, camera.position);
      placeGrowth(pulse, away, camera);
      eyes.end();
      air.update(time, travel, cues.finale, calm, detail < 2 ? particles : 0, away);
      earthArc.show(travel + spin, away > 0 || spin !== 0);
    },
    setDetail(level) {
      detail = level;
    }
  };
  world.setProgress(0, true);
  for (const tree of trees) settle(tree, 0);
  return world;
};
