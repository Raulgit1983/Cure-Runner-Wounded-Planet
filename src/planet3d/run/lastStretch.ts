import {
  CustomBlending,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  type PerspectiveCamera
} from 'three';
import type { Kit, World } from '../contracts';
import { PLANET_RADIUS } from '../content/worldConfig';
import { clamp01, mix, smoothstep } from '../core/random';
import { LAST_STRETCH, type Stretch } from './ending';

/**
 * What tells the hero that he is arriving, in any world: a column of light on
 * the horizon, thin at first, and the ground that lights itself ahead of him,
 * one light per beat, up to the place where the object waits.
 */
export interface LastStretch {
  readonly node: Group;
  /** A new run: where it ends, and how much ground a beat is. */
  lay(stretch: Stretch, beatAngle: number): void;
  /**
   * `beats`: the hero's place on the course. `gone` 0..1: he has arrived, and
   * the column gives itself to the ring that leaves his feet. `dangers`: what can
   * hurt; within a beat of it no light stands, or it would look like something to catch.
   */
  update(beats: number, travel: number, seconds: number, gone: number, camera: PerspectiveCamera, calm: boolean, dangers: readonly { beat: number }[]): void;
}

/** The ground curves away about here: the foot of the column stays behind it. */
const HORIZON = 0.4;
/** A light is lit this many beats before the hero steps on it. */
const LEAD = 2.7;
/**
 * The ground itself is seen almost from the side, so each light also stands up:
 * a short column of light on either side of the path, taller the nearer it is to
 * the goal. Those on this side stay low, under the notes.
 */
const POSTS = [
  { across: -0.95, first: 0.9, last: 2.3 },
  { across: 1.25, first: 0.55, last: 1.05 }
] as const;
const POST_WIDTH = 0.5;
const COLUMN = { width: [0.5, 1.5], height: [7, 15] } as const;
/** A light on the side of the path, if the world has one near that beat. */
const NEAR = Math.cos(0.42);

const besideDanger = (dangers: readonly { beat: number }[], beat: number) => {
  for (const danger of dangers) if (Math.abs(danger.beat - beat) <= 1) return true;
  return false;
};

export const createLastStretch = ({ uniforms, disposer }: Kit, world: World): LastStretch => {
  const power = { value: 0 };
  // Multisampling reads vAt outside the triangle, far outside on a thin one: here and
  // in the posts what is left of the height is held between 0 and 1.
  const column = new Mesh(
    disposer.add(new PlaneGeometry(1, 1, 1, 12).translate(0, 0.5, 0)),
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-column',
        transparent: true,
        depthWrite: false,
        side: 2,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        uniforms: { uPower: power, uTime: uniforms.uTime, uPulse: uniforms.uPulse, uDetail: uniforms.uDetail },
        vertexShader: `varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uPower; uniform float uTime; uniform float uPulse; uniform sampler2D uDetail;
          varying vec2 vAt;
          void main() {
            float strokes = texture2D(uDetail, vec2(vAt.x * 0.22, vAt.y * 0.9 - uTime * 0.05)).r;
            float x = abs(vAt.x - 0.5) * 2.0 + (strokes - 0.35) * 0.10;
            float fade = pow(clamp(1.0 - vAt.y, 0.0, 1.0), 1.3);
            float core = 1.0 - smoothstep(0.10, 0.30, x);
            // Amber around it, or it would vanish in front of a pale moon.
            float veil = (1.0 - smoothstep(0.15, 1.0, x)) * 0.42;
            float line = (1.0 - smoothstep(0.0, 0.07, abs(x - 0.36))) * 0.35;
            float force = uPower * fade * (0.9 + 0.12 * uPulse);
            vec3 colour = vec3(1.0, 0.72, 0.34) * veil + vec3(1.12, 1.02, 0.80) * core * 0.9;
            float cover = clamp(veil + core * 0.9 + line, 0.0, 1.0);
            gl_FragColor = vec4(mix(colour, vec3(0.45, 0.24, 0.16) * cover, line) * force * (1.0 - strokes * 0.2), clamp(cover * force, 0.0, 1.0));
          }`
      })
    )
  );
  column.frustumCulled = false;
  column.renderOrder = 4;
  column.visible = false;

  // The steps of light: a drawn ring with a soft floor, lying on each beat.
  const steps = LAST_STRETCH + 1;
  const plate = disposer.add(new PlaneGeometry(1.7, 1.45, 6, 1).rotateX(-Math.PI / 2));
  const position = plate.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    position.setY(i, Math.sqrt(PLANET_RADIUS ** 2 - x * x) - PLANET_RADIUS);
  }
  const light = new InstancedBufferAttribute(new Float32Array(steps), 1).setUsage(DynamicDrawUsage);
  plate.setAttribute('aLit', light);
  const ground = new InstancedMesh(
    plate,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-step-of-light',
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -6,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        uniforms: { uDetail: uniforms.uDetail, uPulse: uniforms.uPulse },
        vertexShader: `
          attribute float aLit; varying float vLit; varying vec2 vAt;
          void main() {
            vLit = aLit; vAt = uv * 2.0 - 1.0;
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uDetail; uniform float uPulse; varying float vLit; varying vec2 vAt;
          void main() {
            float marks = texture2D(uDetail, vAt * 0.4).r;
            float r = length(vAt) + (marks - 0.35) * 0.06;
            // It opens like a drop on water, and stays as a drawn ring.
            float edge = 0.30 + 0.52 * vLit;
            float ring = 1.0 - smoothstep(0.03, 0.11, abs(r - edge));
            float floor_ = (1.0 - smoothstep(0.0, max(edge, 0.0001), r)) * 0.55;
            float cover = clamp((ring * 0.95 + floor_) * vLit, 0.0, 1.0) * (1.0 - marks * 0.35);
            vec3 colour = mix(vec3(1.10, 1.04, 0.86), vec3(1.0, 0.70, 0.26), smoothstep(edge - 0.02, edge + 0.07, r));
            gl_FragColor = vec4(colour * cover * (0.9 + 0.15 * uPulse), clamp(cover * 0.85, 0.0, 1.0));
          }`
      })
    ),
    steps
  );
  disposer.add(ground);
  ground.frustumCulled = false;
  ground.renderOrder = 2;
  ground.visible = false;
  world.ground.add(ground);
  // The same light, standing. It turns its flat side to the lens by itself.
  // The last one has next to no height, so its direction keeps a floor.
  const post = disposer.add(new PlaneGeometry(1, 1).translate(0, 0.5, 0));
  const lit = new InstancedBufferAttribute(new Float32Array(steps * POSTS.length), 1).setUsage(DynamicDrawUsage);
  post.setAttribute('aLit', lit);
  const posts = new InstancedMesh(
    post,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-post-of-light',
        transparent: true,
        depthWrite: false,
        side: 2,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        uniforms: { uDetail: uniforms.uDetail, uPulse: uniforms.uPulse },
        vertexShader: `
          attribute float aLit; varying float vLit; varying vec2 vAt;
          void main() {
            vLit = aLit; vAt = vec2(position.x * 2.0, position.y);
            vec4 foot = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            vec3 tall = (modelMatrix * instanceMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
            vec3 turn = cross(tall, cameraPosition - foot.xyz);
            vec3 across = turn / max(length(turn), 0.000001) * ${POST_WIDTH.toFixed(2)};
            // It shoots up out of the ground and settles.
            float rise = aLit * (1.0 + 0.35 * sin(3.1416 * aLit));
            gl_Position = projectionMatrix * viewMatrix * vec4(foot.xyz + across * position.x * (0.5 + 0.5 * aLit) + tall * position.y * rise, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uDetail; uniform float uPulse; varying float vLit; varying vec2 vAt;
          void main() {
            float marks = texture2D(uDetail, vec2(vAt.x * 0.3, vAt.y * 0.6)).r;
            // Straight sides, as the column has: with a point it would be a fire.
            float x = abs(vAt.x) + (marks - 0.35) * 0.18;
            float veil = 1.0 - smoothstep(0.35, 1.0, x);
            float core = 1.0 - smoothstep(0.22, 0.46, x);
            // Its pencil line, or it would vanish against an orange sky.
            float line = 1.0 - smoothstep(0.03, 0.12, abs(x - 0.56));
            float fade = pow(clamp(1.0 - vAt.y, 0.0, 1.0), 0.8) * smoothstep(0.0, 0.06, vAt.y);
            float cover = clamp(veil * 0.42 + core * 0.8 + line * 0.35, 0.0, 1.0) * fade * vLit;
            vec3 colour = mix(mix(vec3(1.0, 0.80, 0.42), vec3(0.55, 0.30, 0.16), line * 0.75), vec3(1.24, 1.18, 0.94), core);
            gl_FragColor = vec4(colour * cover * (0.92 + 0.12 * uPulse), clamp(cover * 0.9, 0.0, 1.0));
          }`
      })
    ),
    steps * POSTS.length
  );
  disposer.add(posts);
  posts.frustumCulled = false;
  posts.renderOrder = 3;
  posts.visible = false;
  world.ground.add(posts);
  const node = new Group();
  node.add(column);

  const matrix = new Matrix4();
  const size = new Vector3();
  const up = new Vector3();
  const side = new Vector3();
  const face = new Vector3();
  let stretch: Stretch = { meet: Infinity, seen: Infinity, lights: Infinity, theme: Infinity, over: Infinity };
  let beatAngle = 0;
  let next = 0;

  /** The world's own light nearest to that place: a panel, a crystal, a tree. */
  const wakeNear = (beat: number) => {
    const x = Math.sin(beat * beatAngle);
    const y = Math.cos(beat * beatAngle);
    let best = -1;
    let closest = NEAR;
    for (let index = 0; index < world.lights.length; index += 1) {
      const near = world.lights[index][0] * x + world.lights[index][1] * y;
      if (near > closest) {
        closest = near;
        best = index;
      }
    }
    if (best >= 0) world.setLight(best, 1);
    // Seen also where everything was already lit: the light runs along the path.
    world.emitWave(beat * beatAngle, 0, 0.7);
  };

  return {
    node,
    lay(value, angle) {
      stretch = value;
      beatAngle = angle;
      next = 0;
      light.array.fill(0);
      lit.array.fill(0);
      light.needsUpdate = lit.needsUpdate = true;
      for (let i = 0; i < steps; i += 1) {
        const track = (stretch.lights + i) * angle;
        matrix.makeRotationZ(-track);
        matrix.setPosition(Math.sin(track) * (PLANET_RADIUS + 0.05), Math.cos(track) * (PLANET_RADIUS + 0.05), 0);
        ground.setMatrixAt(i, matrix);
        POSTS.forEach(({ across, first, last }, row) => {
          // The last one is the column itself: nothing small stands there.
          const tall = i === steps - 1 ? 0.0001 : mix(first, last, i / (steps - 2));
          const height = Math.sqrt(PLANET_RADIUS ** 2 - across * across) + 0.02;
          matrix.makeRotationZ(-track).scale(size.set(1, tall, 1));
          matrix.setPosition(Math.sin(track) * height, Math.cos(track) * height, across);
          posts.setMatrixAt(row * steps + i, matrix);
        });
      }
      ground.instanceMatrix.needsUpdate = posts.instanceMatrix.needsUpdate = true;
      ground.visible = posts.visible = false;
      column.visible = false;
    },
    update(beats, travel, seconds, gone, camera, calm, dangers) {
      const seen = smoothstep(stretch.seen, stretch.seen + 6, beats) * (1 - smoothstep(0.55, 1, gone));
      column.visible = seen > 0.01;
      if (column.visible) {
        const near = clamp01((beats - stretch.seen) / (stretch.meet - stretch.seen));
        const angle = gone > 0 ? 0 : Math.max(0, Math.min(HORIZON, stretch.meet * beatAngle - travel));
        up.set(Math.sin(angle), Math.cos(angle), 0);
        column.position.copy(up).multiplyScalar(PLANET_RADIUS - 0.15);
        // Behind him when he gets there, so that nothing washes over his face.
        column.position.z = -0.8;
        // It stands on the ground and turns its flat side to the lens.
        face.copy(camera.position).sub(column.position);
        side.crossVectors(up, face).normalize();
        face.crossVectors(side, up);
        matrix.makeBasis(side, up, face);
        column.quaternion.setFromRotationMatrix(matrix);
        const grown = near * near;
        column.scale.set(mix(COLUMN.width[0], COLUMN.width[1], grown) * (1 - 0.85 * gone), mix(COLUMN.height[0], COLUMN.height[1], grown), 1);
        power.value = seen * mix(0.55, 1, grown);
      }

      while (next < steps && beats >= stretch.lights + next - LEAD) {
        wakeNear(stretch.lights + next);
        next += 1;
        ground.visible = posts.visible = true;
      }
      if (!ground.visible) return;
      const rise = 1 - Math.exp(-seconds * (calm ? 4 : 9));
      let left = 0;
      for (let i = 0; i < next; i += 1) {
        // Behind him they go out again, unhurried.
        const behind = beats - (stretch.lights + i);
        const wanted = gone > 0 || besideDanger(dangers, stretch.lights + i) ? 0 : 1 - smoothstep(1, 4, behind);
        const now = light.getX(i) + (wanted - light.getX(i)) * rise;
        light.setX(i, now);
        for (let row = 0; row < POSTS.length; row += 1) lit.setX(row * steps + i, now);
        left = Math.max(left, now);
      }
      light.needsUpdate = lit.needsUpdate = true;
      if (gone >= 1 && left < 0.01) ground.visible = posts.visible = false;
    }
  };
};
