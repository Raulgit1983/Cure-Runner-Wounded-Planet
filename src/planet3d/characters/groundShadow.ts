import { Color, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, Vector3, type Texture } from 'three';
import { PLANET_RADIUS } from '../content/worldConfig';
import type { Disposer } from '../render/disposer';

/**
 * Shadows for drawings. A blob gives contact on every tier; the "cast" shadow
 * lays the pose's own silhouette on the curved ground, away from the moon light.
 * It replaces a shadow map: same read, one quad, and the shape is Mateo's.
 *
 * The blob is dark well out towards its edge, because its middle is hidden by
 * the body that throws it: with a soft middle only, Raúl could not see the
 * hero's shadow at all on the pale ground of the healed planet (December 2026).
 */
const groundVertex = (follow: boolean) => /* glsl */ `
  varying vec2 vUv;
  uniform vec3 uCentre; uniform vec3 uAcross; uniform vec3 uAway; uniform float uLift;
  void main() {
    vUv = uv;
    vec3 p = uCentre + uAcross * position.x + uAway * position.y;
    p.y = sqrt(max(0.0, ${(PLANET_RADIUS * PLANET_RADIUS).toFixed(1)} - p.x * p.x - p.z * p.z)) + uLift;
    gl_Position = projectionMatrix * viewMatrix * ${follow ? 'modelMatrix * ' : ''}vec4(p, 1.0);
  }
`;

/** Flatter than any pose. Without a floor, a body of no height would throw an endless shadow. */
const FLATTEST = 0.05;

export interface GroundShadow {
  readonly blob: Mesh;
  readonly cast: Mesh;
  castEnabled: boolean;
  /** Height of what the shadow lies on: 0, or the top of a ledge. */
  floor: number;
  /** Height of the body now against its rest: a squashed one is lower and wider. */
  squash: number;
  /** `x`/`z` on the ground, `height` above it, `size` of the drawing. */
  update(x: number, z: number, height: number, strength?: number, scale?: number): void;
  setSilhouette(texture: Texture): void;
}

export const createGroundShadow = (
  options: {
    width: number;
    /** Drawing canvas size in world units and where its feet are (0..1). */
    canvas: number;
    footline: number;
    across: Vector3;
    away: Vector3;
    /** Goes where its parent is moved, turned and scaled. Without it: always on the planet's own ground. */
    follow?: boolean;
  },
  silhouette: Texture,
  disposer: Disposer
): GroundShadow => {
  const ink = new Color('#140f22');
  const blobUniforms = {
    uCentre: { value: new Vector3() },
    uAcross: { value: new Vector3(1, 0, 0) },
    uAway: { value: new Vector3(0, 0, -1) },
    uLift: { value: 0.075 },
    uInk: { value: ink },
    uStrength: { value: 0.6 }
  };
  const plane = disposer.add(new PlaneGeometry(1, 1, 8, 8));
  const blob = new Mesh(
    plane,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-blob-shadow',
        transparent: true,
        side: DoubleSide,
        depthWrite: false,
        uniforms: blobUniforms,
        vertexShader: groundVertex(options.follow === true),
        // More than 1 or less than 0 here would multiply the picture below, which nothing clamps.
        fragmentShader: `
          uniform vec3 uInk; uniform float uStrength; varying vec2 vUv;
          void main() {
            float r = length(vUv - 0.5) * 2.0;
            gl_FragColor = vec4(uInk, clamp(pow(max(1.0 - smoothstep(0.0, 1.0, r), 0.0), 0.45) * uStrength, 0.0, 1.0));
          }`
      })
    )
  );
  const castUniforms = {
    uCentre: { value: new Vector3() },
    uAcross: { value: options.across.clone() },
    uAway: { value: options.away.clone() },
    uLift: { value: 0.07 },
    uInk: { value: ink },
    uStrength: { value: 0.34 },
    uMap: { value: silhouette }
  };
  const castGeometry = disposer.add(new PlaneGeometry(1, 1, 10, 10));
  // Shift so y = 0 is the line under the feet and one unit is the whole canvas.
  castGeometry.translate(0, 0.5 - options.footline, 0);
  const cast = new Mesh(
    castGeometry,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-cast-shadow',
        transparent: true,
        side: DoubleSide,
        depthWrite: false,
        uniforms: castUniforms,
        vertexShader: groundVertex(options.follow === true),
        fragmentShader: `
          uniform sampler2D uMap; uniform vec3 uInk; uniform float uStrength; varying vec2 vUv;
          void main() {
            float shape = texture2D(uMap, vUv, 2.5).a;
            float fade = 1.0 - smoothstep(0.15, 1.05, vUv.y);
            gl_FragColor = vec4(uInk, clamp(shape * uStrength * fade, 0.0, 1.0));
          }`
      })
    )
  );
  blob.frustumCulled = false;
  cast.frustumCulled = false;
  blob.renderOrder = 5;
  cast.renderOrder = 5;
  let castEnabled = true;
  let floor = 0;
  let squash = 1;

  return {
    blob,
    cast,
    get castEnabled() {
      return castEnabled;
    },
    set castEnabled(value) {
      castEnabled = value;
      cast.visible = value;
    },
    get floor() {
      return floor;
    },
    set floor(value) {
      floor = value;
      blobUniforms.uLift.value = 0.075 + value;
      castUniforms.uLift.value = 0.07 + value;
    },
    get squash() {
      return squash;
    },
    set squash(value) {
      squash = value;
    },
    setSilhouette(texture) {
      castUniforms.uMap.value = texture;
    },
    update(x, z, height, strength = 1, scale = 1) {
      // Never more than touching: over 1 the shadow would take light the picture does not have.
      // It thins slowly as he rises: in a jump it is what shows where he will land.
      const near = Math.exp(-Math.max(0, height) * 0.5);
      // Asked this way round, a number that is not one gets the floor too.
      const tall = squash > FLATTEST ? squash : FLATTEST;
      const wide = 1 / Math.sqrt(tall);
      // A little wider than the body, so that it shows all round it.
      const size = options.width * scale * wide * (0.8 + 0.42 * near);
      blobUniforms.uCentre.value.set(x, 0, z);
      blobUniforms.uAcross.value.set(size, 0, 0);
      blobUniforms.uAway.value.set(0, 0, -size * 0.7);
      blobUniforms.uStrength.value = 0.95 * near * strength;
      castUniforms.uCentre.value
        .set(x, 0, z)
        .addScaledVector(options.away, (height / options.canvas) * scale);
      castUniforms.uAcross.value.copy(options.across).multiplyScalar(options.canvas * scale * wide);
      castUniforms.uAway.value.copy(options.away).multiplyScalar(scale * tall);
      castUniforms.uStrength.value = 0.75 * (0.35 + 0.65 * near) * strength;
    }
  };
};
