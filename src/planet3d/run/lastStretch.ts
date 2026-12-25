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
   * the column gives itself to the ring that leaves his feet.
   */
  update(beats: number, travel: number, seconds: number, gone: number, camera: PerspectiveCamera, calm: boolean): void;
}

/** The ground curves away about here: the foot of the column stays behind it. */
const HORIZON = 0.4;
/** A light is lit this many beats before the hero steps on it. */
const LEAD = 1.7;
const COLUMN = { width: [0.5, 1.5], height: [7, 15] } as const;
/** A light on the side of the path, if the world has one near that beat. */
const NEAR = Math.cos(0.42);

export const createLastStretch = ({ uniforms, disposer }: Kit, world: World): LastStretch => {
  const power = { value: 0 };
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
            float fade = pow(1.0 - vAt.y, 1.3);
            float core = smoothstep(0.30, 0.10, x);
            // Amber around it, or it would vanish in front of a pale moon.
            float veil = smoothstep(1.0, 0.15, x) * 0.42;
            float line = smoothstep(0.07, 0.0, abs(x - 0.36)) * 0.35;
            float force = uPower * fade * (0.9 + 0.12 * uPulse);
            vec3 colour = vec3(1.0, 0.72, 0.34) * veil + vec3(1.12, 1.02, 0.80) * core * 0.9;
            float cover = clamp(veil + core * 0.9 + line, 0.0, 1.0);
            gl_FragColor = vec4(mix(colour, vec3(0.45, 0.24, 0.16) * cover, line) * force * (1.0 - strokes * 0.2), cover * force);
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
            float ring = smoothstep(0.11, 0.03, abs(r - edge));
            float floor_ = smoothstep(edge, 0.0, r) * 0.55;
            float cover = clamp((ring * 0.95 + floor_) * vLit, 0.0, 1.0) * (1.0 - marks * 0.35);
            gl_FragColor = vec4(vec3(1.10, 1.04, 0.86) * cover * (0.9 + 0.15 * uPulse), cover * 0.72);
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
  const node = new Group();
  node.add(column);

  const matrix = new Matrix4();
  const up = new Vector3();
  const side = new Vector3();
  const face = new Vector3();
  let stretch: Stretch = { meet: Infinity, seen: Infinity, lights: Infinity, theme: Infinity };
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
      light.needsUpdate = true;
      for (let i = 0; i < steps; i += 1) {
        const track = (stretch.lights + i) * angle;
        matrix.makeRotationZ(-track);
        matrix.setPosition(Math.sin(track) * (PLANET_RADIUS + 0.05), Math.cos(track) * (PLANET_RADIUS + 0.05), 0);
        ground.setMatrixAt(i, matrix);
      }
      ground.instanceMatrix.needsUpdate = true;
      ground.visible = false;
      column.visible = false;
    },
    update(beats, travel, seconds, gone, camera, calm) {
      const seen = smoothstep(stretch.seen, stretch.seen + 6, beats) * (1 - gone);
      column.visible = seen > 0.01;
      if (column.visible) {
        const near = clamp01((beats - stretch.seen) / (stretch.meet - stretch.seen));
        const angle = Math.min(HORIZON, stretch.meet * beatAngle - travel);
        up.set(Math.sin(angle), Math.cos(angle), 0);
        column.position.copy(up).multiplyScalar(PLANET_RADIUS - 0.15);
        // It stands on the ground and turns its flat side to the lens.
        face.copy(camera.position).sub(column.position);
        side.crossVectors(up, face).normalize();
        face.crossVectors(side, up);
        matrix.makeBasis(side, up, face);
        column.quaternion.setFromRotationMatrix(matrix);
        const grown = near * near;
        column.scale.set(mix(COLUMN.width[0], COLUMN.width[1], grown) * (1 + gone * 1.6), mix(COLUMN.height[0], COLUMN.height[1], grown), 1);
        power.value = seen * mix(0.55, 1, grown);
      }

      while (next < steps && beats >= stretch.lights + next - LEAD) {
        wakeNear(stretch.lights + next);
        next += 1;
        ground.visible = true;
      }
      if (!ground.visible) return;
      const rise = 1 - Math.exp(-seconds * (calm ? 4 : 9));
      let left = 0;
      for (let i = 0; i < next; i += 1) {
        // Behind him they go out again, unhurried.
        const behind = beats - (stretch.lights + i);
        const wanted = gone > 0 ? 0 : 1 - smoothstep(1, 4, behind);
        const now = light.getX(i) + (wanted - light.getX(i)) * rise;
        light.setX(i, now);
        left = Math.max(left, now);
      }
      light.needsUpdate = true;
      if (gone >= 1 && left < 0.01) ground.visible = false;
    }
  };
};
