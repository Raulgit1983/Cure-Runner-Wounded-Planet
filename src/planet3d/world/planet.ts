import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  IcosahedronGeometry,
  Mesh,
  Points,
  type PerspectiveCamera,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Object3D
} from 'three';
import { PLANET_RADIUS, type PlanetPalette } from '../content/worldConfig';
import { clamp01 } from '../core/random';
import { trackPose } from '../core/trackSpace';
import { standOnTrack } from './standOnTrack';
import type { Disposer } from '../render/disposer';
import { LOW_AHEAD, windowed, type ArcWindow } from '../render/arcWindow';
import { createInkHullMaterial, createToonMaterial, lightingGlsl } from '../render/inkMaterials';
import { LIGHT_SLOTS, WAVE_SLOTS, type WorldUniforms } from '../render/worldUniforms';
import { createLensGeometry, createMetalworkGeometry } from './metalwork';
import { createPanelGeometry, createPanelMaterial } from './panels';
import { lightForProgress, type PlanetLayout } from './planetLayout';
import { createGarden, type Garden } from './garden';
import { createRoots } from './roots';
import {
  createBandageGeometry,
  createBandageTexture,
  createInkGeometry,
  createMossGeometry,
  createVeinGeometry
} from './surfaceDrawings';

export interface Planet {
  /** Rotates under the hero. Parent notes and hazards here. */
  readonly node: Group;
  readonly layout: PlanetLayout;
  /** Small plants along the path. */
  readonly garden: Garden;
  /** Radians run so far. The hero stands on this track angle. */
  travel: number;
  /** Opening only: radians added to the turn, so the shot can be composed. */
  spin: number;
  /**
   * Target light of one panel or hub (0..1). It eases in over `update`.
   * Indices: `layout.panels[i].light` and `layout.hubs[i].light`.
   */
  setLight(index: number, value: number, immediate?: boolean): void;
  getLight(index: number): number;
  /** Lights everything in wake order. Used by the debug handle and finale. */
  setProgress(progress: number, immediate?: boolean): void;
  /** Mean light of the whole planet, 0..1. */
  readonly awake: number;
  /** A ring of light that crosses the panels from a point of the track. */
  emitWave(angle: number, lateral?: number, power?: number): void;
  /**
   * Puts an object on the track so that it turns with the planet. The object's
   * +Y points away from the ground and +X in the running direction.
   */
  placeOnTrack(object: Object3D, angle: number, height?: number, lateral?: number): void;
  /** Draws only the arc the running camera can see, or everything. */
  showArc(whole: boolean, camera: PerspectiveCamera): void;
  /** Fewer things on small phones. 1: no ink on the garden. 2: no garden, no cracks. */
  setDetail(level: 0 | 1 | 2): void;
  update(seconds: number): void;
}

const WAVE_SPEED = 1.5;

export const createPlanet = (
  layout: PlanetLayout,
  uniforms: WorldUniforms,
  disposer: Disposer,
  palette: PlanetPalette
): Planet => {
  const node = new Group();
  const count = layout.lightCount;
  const targets = new Float32Array(count);
  const lights = uniforms.uLight.value;
  const sway = { value: 0.34 };

  // The heart: seen only through the slits between panels.
  const core = new Mesh(
    disposer.add(new SphereGeometry(PLANET_RADIUS - 0.4, 48, 32)),
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-core',
        uniforms: {
          uPulse: uniforms.uPulse,
          uProgress: uniforms.uProgress,
          uCore: { value: new Color(palette.core) }
        },
        vertexShader: `void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uPulse; uniform float uProgress; uniform vec3 uCore;
          void main() {
            float power = 0.20 + 1.05 * uProgress + (0.10 + 0.30 * uProgress) * uPulse;
            gl_FragColor = vec4(uCore * uCore * power, 1.0);
          }`
      })
    )
  );
  const panels = new Mesh(
    disposer.add(createPanelGeometry(layout)),
    disposer.add(createPanelMaterial(uniforms, palette))
  );

  const metalGeometry = disposer.add(createMetalworkGeometry(layout, palette));
  const metalMaterial = disposer.add(createToonMaterial(uniforms, { core: palette.core, glow: 'metal' }));
  const hull = disposer.add(createInkHullMaterial(uniforms, { colour: palette.ink }));
  const metal = new Mesh(metalGeometry, metalMaterial);
  const metalInk = new Mesh(metalGeometry, hull);

  const lenses = new Mesh(
    disposer.add(createLensGeometry(layout)),
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-lens',
        uniforms: { ...uniforms, uCore: { value: new Color(palette.core) } },
        vertexShader: /* glsl */ `
          uniform float uLight[${LIGHT_SLOTS}];
          attribute vec2 aLight;
          attribute vec2 aMark;
          varying float vLight;
          varying vec2 vMark;
          varying vec3 vNormalW;
          varying vec3 vWorld;
          void main() {
            vLight = uLight[int(aLight.x + 0.5)];
            vMark = aMark;
            vNormalW = normalize(mat3(modelMatrix) * normal);
            vec4 world = modelMatrix * vec4(position, 1.0);
            vWorld = world.xyz;
            gl_Position = projectionMatrix * viewMatrix * world;
          }
        `,
        // Multisampling reads the normal outside the triangle, where it may have no length;
        // and the middle of the glass has no direction.
        fragmentShader: /* glsl */ `
          ${lightingGlsl}
          uniform sampler2D uDetail;
          uniform vec3 uCore;
          varying float vLight;
          varying vec2 vMark;
          varying vec3 vNormalW;
          varying vec3 vWorld;
          void main() {
            vec3 n = vNormalW / max(length(vNormalW), 0.000001);
            vec3 view = normalize(cameraPosition - vWorld);
            float r = length(vMark);
            vec3 marks = texture2D(uDetail, vMark * 0.8).rgb;
            // Asleep: smoky glass with one drawn highlight.
            vec3 glass = mix(vec3(0.075, 0.105, 0.105), vec3(0.20, 0.27, 0.245), 1.0 - smoothstep(0.1, 0.95, r));
            glass *= 1.0 - marks.x * 0.35;
            vec3 colour = pencilLight(glass, n, view, marks);
            float arc = (1.0 - smoothstep(0.02, 0.055, abs(r - 0.68))) * smoothstep(0.5, 0.9, dot(vMark + 1e-4, vec2(-0.6, 0.8)) / max(length(vMark + 1e-4), 0.000001));
            colour += vec3(0.55, 0.66, 0.62) * arc * (0.5 + 0.5 * marks.x);
            // Awake: a small sun of green light, breathing on the beat.
            float heart = exp(-r * r * 2.6);
            float beat = 0.86 + 0.30 * uPulse;
            vec3 lit = mix(uCore * vec3(0.30, 0.66, 0.42), uCore * 1.02, heart) * beat;
            lit += vec3(1.0, 1.0, 0.92) * exp(-r * r * 14.0) * 0.55;
            lit *= 1.0 - marks.x * 0.16;
            lit *= 1.0 + gloryRing(vWorld) * 0.9 + gloryPassed(vWorld) * 0.32;
            colour = mix(colour, lit * (0.9 + 0.55 * vLight), smoothstep(0.02, 0.9, vLight));
            colour *= 1.0 - smoothstep(0.86, 1.0, r) * 0.75;
            gl_FragColor = vec4(colour, 1.0);
          }
        `
      })
    )
  );

  const flatInk = new Mesh(
    disposer.add(createInkGeometry(layout, palette)),
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-crack-ink',
        vertexColors: true,
        vertexShader: `varying vec3 vInk; void main() { vInk = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying vec3 vInk; void main() { gl_FragColor = vec4(vInk, 1.0); }`
      })
    )
  );

  const veins = new Mesh(
    disposer.add(createVeinGeometry(layout, palette)),
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-veins',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: {
          uLight: uniforms.uLight,
          uTime: uniforms.uTime,
          uPulse: uniforms.uPulse,
          uCore: { value: new Color(palette.core) }
        },
        vertexShader: /* glsl */ `
          uniform float uLight[${LIGHT_SLOTS}];
          attribute vec2 aLight;
          attribute float aAlong;
          varying float vLight;
          varying float vAlong;
          void main() {
            vLight = uLight[int(aLight.x + 0.5)];
            vAlong = aAlong;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        // A sine may round to a hair below -1, and pow of a negative number is undefined.
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform float uPulse; uniform vec3 uCore;
          varying float vLight; varying float vAlong;
          void main() {
            float grown = 1.0 - smoothstep(vLight * 1.2 - 0.12, vLight * 1.2, vAlong);
            float travel = pow(clamp(0.5 + 0.5 * sin(vAlong * 6.0 - uTime * 2.4), 0.0, 1.0), 8.0);
            float power = grown * (0.42 + 0.7 * travel + 0.25 * uPulse) * (1.0 - vAlong * 0.5);
            gl_FragColor = vec4(uCore * power, 1.0);
          }
        `
      })
    )
  );
  veins.renderOrder = 2;

  const moss = new Mesh(
    disposer.add(createMossGeometry(palette)),
    disposer.add(createToonMaterial(uniforms, { core: palette.core, glow: 'root', markScale: 0.9 }))
  );

  const bandageTexture = disposer.add(createBandageTexture(palette));
  const bandage = new Mesh(
    disposer.add(createBandageGeometry()),
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-bandage',
        transparent: true,
        uniforms: { ...uniforms, uMap: { value: bandageTexture } },
        vertexShader: /* glsl */ `
          attribute vec2 aMark;
          varying vec2 vMark; varying vec3 vNormalW; varying vec3 vWorld;
          void main() {
            vMark = aMark;
            vNormalW = normalize(mat3(modelMatrix) * normal);
            vec4 world = modelMatrix * vec4(position, 1.0);
            vWorld = world.xyz;
            gl_Position = projectionMatrix * viewMatrix * world;
          }
        `,
        fragmentShader: /* glsl */ `
          ${lightingGlsl}
          uniform sampler2D uMap; uniform sampler2D uDetail;
          varying vec2 vMark; varying vec3 vNormalW; varying vec3 vWorld;
          void main() {
            vec4 map = texture2D(uMap, vMark);
            if (map.a < 0.4) discard;
            vec3 marks = texture2D(uDetail, vMark * vec2(1.1, 0.4)).rgb;
            vec3 lit = pencilLight(map.rgb, normalize(vNormalW), normalize(cameraPosition - vWorld), marks);
            gl_FragColor = vec4(lit, 1.0);
          }
        `
      })
    )
  );

  const rootSet = createRoots(layout, palette);
  const rootGeometry = disposer.add(rootSet.roots);
  const cuffGeometry = disposer.add(rootSet.cuffs);
  const rootMaterial = disposer.add(
    createToonMaterial(uniforms, { core: palette.core, glow: 'root', sway, markScale: 0.55 })
  );
  const roots = new Mesh(rootGeometry, rootMaterial);
  const rootsInk = new Mesh(
    rootGeometry,
    disposer.add(createInkHullMaterial(uniforms, { colour: palette.ink, sway, thickness: 0.026 }))
  );
  const cuffs = new Mesh(cuffGeometry, metalMaterial);
  const cuffsInk = new Mesh(cuffGeometry, hull);

  const budGeometry = disposer.add(new BufferGeometry());
  const attribute = (name: string, size: number, values: number[]) =>
    budGeometry.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
  attribute('position', 3, rootSet.buds.flatMap((bud) => bud.position.toArray()));
  attribute('aSway', 1, rootSet.buds.map((bud) => bud.sway));
  attribute('aAlong', 1, rootSet.buds.map((bud) => bud.along));
  attribute('aSize', 1, rootSet.buds.map((bud) => bud.size));
  attribute('aLightIndex', 1, rootSet.buds.map((bud) => bud.light));
  const pointScale = { value: 1 };
  const buds = new Points(
    budGeometry,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-buds',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: {
          uTime: uniforms.uTime,
          uPulse: uniforms.uPulse,
          uLight: uniforms.uLight,
          uSway: sway,
          uPointScale: pointScale
        },
        // The floor under the depth is nearer than anything the camera draws.
        vertexShader: /* glsl */ `
          uniform float uTime; uniform float uSway; uniform float uPulse; uniform float uPointScale;
          uniform float uLight[${LIGHT_SLOTS}];
          attribute float aSway; attribute float aAlong; attribute float aSize; attribute float aLightIndex;
          varying float vPower;
          void main() {
            float bend = aSway * aSway * uSway;
            vec3 p = position + bend * vec3(
              sin(uTime * 0.9 + position.z * 0.35),
              cos(uTime * 0.7 + position.x * 0.30),
              sin(uTime * 0.8 + position.y * 0.33));
            float light = uLight[int(aLightIndex + 0.5)];
            vPower = smoothstep(aAlong * 0.7, aAlong * 0.7 + 0.3, light) * (0.8 + 0.4 * uPulse);
            vec4 view = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * view;
            gl_PointSize = aSize * 9.0 * uPointScale / max(-view.z, 0.1);
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vPower;
          void main() {
            float r = length(gl_PointCoord - 0.5) * 2.0;
            float disc = 1.0 - smoothstep(0.20, 0.30, r);
            float halo = exp(-r * r * 5.0) * (1.0 - smoothstep(0.7, 1.0, r));
            vec3 colour = vec3(1.25, 1.35, 0.72) * disc + vec3(0.40, 0.85, 0.42) * halo * 0.8;
            gl_FragColor = vec4(colour * vPower, 1.0);
          }
        `
      })
    )
  );
  buds.onBeforeRender = (renderer, _scene, camera) => {
    const target = renderer.getRenderTarget();
    const height = target ? target.height : renderer.domElement.height;
    pointScale.value = height * camera.projectionMatrix.elements[5] * 0.5;
  };
  buds.renderOrder = 3;

  const atmosphere = new Mesh(
    disposer.add(new IcosahedronGeometry(PLANET_RADIUS * 1.22, 5)),
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-atmosphere',
        side: BackSide,
        // Painted right after the sky, so roots stay in front of it cleanly.
        transparent: false,
        depthTest: false,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: {
          uAtmosphere: uniforms.uAtmosphere,
          uPulse: uniforms.uPulse,
          uProgress: uniforms.uProgress,
          uRimDir: uniforms.uRimDir
        },
        vertexShader: `
          varying vec3 vWorld;
          void main() {
            vec4 world = modelMatrix * vec4(position, 1.0);
            vWorld = world.xyz;
            gl_Position = projectionMatrix * viewMatrix * world;
          }`,
        // A ray through the very centre of the planet leaves `at` without a direction.
        fragmentShader: /* glsl */ `
          uniform vec3 uAtmosphere; uniform vec3 uRimDir; uniform float uPulse; uniform float uProgress;
          varying vec3 vWorld;
          void main() {
            // Distance from the planet's centre to the line of sight: 1 at the
            // surface, fading outwards, whatever the camera distance.
            vec3 ray = normalize(vWorld - cameraPosition);
            float closest = length(cross(cameraPosition, ray)) / ${PLANET_RADIUS.toFixed(1)};
            float shell = (1.20 - closest) / 0.20;
            float glow = pow(clamp(shell, 0.0, 1.0), 2.6);
            vec3 at = cameraPosition - ray * dot(cameraPosition, ray);
            at /= max(length(at), 0.000001);
            float side = 0.55 + 0.45 * smoothstep(-0.4, 0.9, dot(at, uRimDir));
            float power = (0.30 + 0.26 * uProgress + 0.05 * uPulse) * side;
            gl_FragColor = vec4(uAtmosphere * glow * power, 1.0);
          }
        `
      })
    )
  );
  atmosphere.renderOrder = -5;

  node.add(
    core, panels, metal, metalInk, lenses, flatInk, veins, moss, bandage,
    roots, rootsInk, cuffs, cuffsInk, buds, atmosphere
  );
  const garden = createGarden(layout, uniforms, disposer, palette);
  node.add(garden.node);
  for (const child of node.children) child.frustumCulled = false;
  const arcs: ArcWindow[] = [
    ...[core, panels, metal, lenses, flatInk, veins, moss].map(({ geometry }) => windowed(geometry, LOW_AHEAD)),
    ...[roots, cuffs].map(({ geometry }) => windowed(geometry))
  ];

  const waveAges = new Float32Array(WAVE_SLOTS).fill(-1);
  const wavePowers = new Float32Array(WAVE_SLOTS);
  let nextWave = 0;
  let awake = 0;
  let travel = 0;
  let spin = 0;

  const measure = () => {
    let sum = 0;
    for (let i = 0; i < count; i += 1) sum += lights[i];
    awake = sum / count;
    uniforms.uProgress.value = awake;
  };

  return {
    node,
    layout,
    garden,
    get travel() {
      return travel;
    },
    set travel(value) {
      travel = value;
      node.rotation.z = (value + spin) % (Math.PI * 2);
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
    getLight(index) {
      return targets[index];
    },
    setProgress(progress, immediate = false) {
      layout.wakeOrder.forEach((light, rank) => {
        targets[light] = lightForProgress(rank, count, clamp01(progress));
      });
      if (immediate) lights.set(targets);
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
    placeOnTrack(object, angle, height = 0, lateral = 0) {
      standOnTrack(object, angle, height, lateral);
      if (object.parent !== node) node.add(object);
    },
    showArc(whole, camera) {
      for (const arc of arcs) arc.show(travel + spin, whole);
      garden.showArc(travel + spin, whole, camera);
    },
    setDetail(level) {
      garden.setDetail(level);
      flatInk.visible = level < 2;
    },
    update(seconds) {
      garden.update(seconds);
      // Quick to wake, slow to fade.
      const wake = 1 - Math.exp(-seconds * 6.5);
      const fade = 1 - Math.exp(-seconds * 2.6);
      for (let i = 0; i < count; i += 1) {
        lights[i] += (targets[i] - lights[i]) * (targets[i] > lights[i] ? wake : fade);
      }
      measure();
      for (let slot = 0; slot < WAVE_SLOTS; slot += 1) {
        if (waveAges[slot] < 0) continue;
        waveAges[slot] += seconds;
        const age = waveAges[slot];
        const life = Math.max(0, 1 - age / 1.5);
        uniforms.uWave.value[slot].w = age * WAVE_SPEED;
        uniforms.uWavePower.value[slot] = wavePowers[slot] * life * life;
        if (life === 0) waveAges[slot] = -1;
      }
    }
  };
};
