import { ImageLoader, Scene, TextureLoader, WebGLRenderer } from 'three';
import moonUrl from '@/assets/worlds/moonlight-mountain/runtime/moonlight-portrait-v2.webp';
import type { PlayableCharacter } from '@/game/content/playableCharacters';
import { createHeroBillboard, type HeroBillboard } from './actors/HeroBillboard';
import { createSharkBillboard, sharkDrawingUrl, type SharkBillboard } from './actors/SharkBillboard';
import { createCameraRig, INTRO_SECONDS, INTRO_TITLE_SECONDS, type CameraRig } from './camera/cameraRig';
import { BEAT_ANGLE, FIXED_STEP } from './content/worldConfig';
import { UNITS_PER_PIXEL } from './game/jumpPhysics';
import { createBeatClock, type BeatClock } from './core/beatClock';
import { createQualityLadder, type QualityTier } from './core/qualityLadder';
import { createDisposer, type Disposer } from './render/disposer';
import { createPencilTextures } from './render/pencilTextures';
import { createPipeline } from './render/pipeline';
import { createMoodBlender, createWorldUniforms, type WorldUniforms } from './render/worldUniforms';
import { createDrift } from './world/drift';
import { createMoonTexture } from './world/moonTexture';
import { createPlanet, type Planet } from './world/planet';
import { createPlanetLayout } from './world/planetLayout';
import { createSky } from './world/sky';

export interface PlanetState {
  time: number;
  beats: number;
  travel: number;
  awake: number;
  intro: number;
  introTitle: boolean;
  introDone: boolean;
  pose: string;
  quality: { level: number; pixelRatio: number };
  size: [number, number];
  running: boolean;
  render: { calls: number; triangles: number; geometries: number; textures: number };
}

/**
 * Called once per fixed step, before the drawings are placed. The gameplay
 * plugs in here: read `clock`, write `ground`, `hero.motion` and lights.
 */
export type StepListener = (seconds: number) => void;

/**
 * How far the ground has turned, in beats. By default it follows the musical
 * clock; the run model takes over because the ground can slow down on its own.
 */
export interface GroundDrive {
  beats: number;
  perSecond: number;
}

export interface PlanetRuntime {
  readonly scene: Scene;
  readonly planet: Planet;
  readonly hero: HeroBillboard;
  readonly shark: SharkBillboard;
  readonly rig: CameraRig;
  readonly clock: BeatClock;
  readonly uniforms: WorldUniforms;
  readonly disposer: Disposer;
  /** Set by the gameplay; null while nothing drives the ground. */
  ground: GroundDrive | null;
  readonly time: number;
  readonly running: boolean;
  /** The title belongs on the picture right now. */
  readonly introTitle: boolean;
  onStep(listener: StepListener): () => void;
  /** After every placement, with the seconds that passed (0 between steps). */
  onPlace(listener: StepListener): () => void;
  /** Once per picture of the live loop. */
  onFrame(listener: () => void): () => void;
  /** Share of particles the quality ladder and reduced motion allow. */
  readonly particles: number;
  /** Starts or resumes the animation loop. */
  start(): void;
  /** Stops the loop; the last picture stays on screen. */
  stop(): void;
  /** Advances the simulation without drawing. */
  advance(seconds: number): void;
  /** Advances the simulation without rAF and draws once. Deterministic. */
  step(seconds: number): void;
  skipIntro(): void;
  /** Lets the camera finish its swoop quickly instead of cutting. */
  hurryIntro(): void;
  playIntro(): void;
  setProgress(progress: number, immediate?: boolean): void;
  setQuality(tier: QualityTier | null): void;
  resize(width: number, height: number): void;
  getState(): PlanetState;
  dispose(): void;
}

export interface RuntimeOptions {
  canvas: HTMLCanvasElement;
  character: PlayableCharacter;
  reducedMotion: () => boolean;
}

const loadImage = (url: string) => new TextureLoader().loadAsync(url);

/**
 * Downloads every drawing the scene shows, before any WebGL context exists.
 * A download that fails here can simply be tried again; once the renderer has
 * been made and thrown away, its canvas cannot make another.
 */
export const preloadDrawings = async (character: PlayableCharacter): Promise<void> => {
  const urls = [moonUrl, sharkDrawingUrl, ...Object.values(character.poses).map((pose) => pose?.url)];
  await Promise.all(urls.filter((url): url is string => Boolean(url)).map((url) => new ImageLoader().loadAsync(url)));
};

/** Phones that say they are small start one or two steps down the ladder. */
const guessLevel = () => {
  const { deviceMemory } = navigator as Navigator & { deviceMemory?: number };
  if (deviceMemory !== undefined && deviceMemory <= 2) return 3;
  if (deviceMemory !== undefined && deviceMemory <= 4) return 1;
  return 0;
};

export const createPlanetRuntime = async (options: RuntimeOptions): Promise<PlanetRuntime> => {
  const disposer = createDisposer();
  const renderer = new WebGLRenderer({
    canvas: options.canvas,
    antialias: false,
    alpha: false,
    stencil: false,
    powerPreference: 'high-performance'
  });
  disposer.onDispose(() => {
    renderer.dispose();
    renderer.forceContextLoss();
  });

  try {
    const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const layout = createPlanetLayout();
    const pencil = createPencilTextures(anisotropy);
    disposer.add(pencil.detail);
    disposer.add(pencil.patina);
    const uniforms = createWorldUniforms(pencil, layout.lightCount);
    const applyMood = createMoodBlender(uniforms);

    const [moonImage, hero, shark] = await Promise.all([
      loadImage(moonUrl),
      createHeroBillboard(options.character, anisotropy, disposer),
      createSharkBillboard(anisotropy, disposer)
    ]);
    const moonTexture = disposer.add(createMoonTexture(moonImage.image as HTMLImageElement));
    moonImage.dispose();

    const scene = new Scene();
    const rig = createCameraRig();
    const sky = createSky(uniforms, moonTexture, disposer);
    const planet = createPlanet(layout, uniforms, disposer);
    const drift = createDrift(uniforms, layout.lightCount, disposer);
    scene.add(sky.node, drift.node, planet.node, hero.node, shark.node);

    const pipeline = createPipeline(renderer, scene, rig.camera, uniforms);
    disposer.onDispose(() => pipeline.dispose());
    const clock = createBeatClock();
    const ladder = createQualityLadder(guessLevel());
    const listeners = new Set<StepListener>();
    const placeListeners = new Set<StepListener>();
    const frameListeners = new Set<() => void>();
    let ground: GroundDrive | null = null;
    let introRate = 1;
    let particles = 1;

    let width = 1;
    let height = 1;
    let time = 0;
    let owed = 0;
    let frameRequest = 0;
    let lastFrame = 0;
    let running = false;
    rig.introTime = 0;
    planet.setProgress(0, true);

    const applyQuality = () => {
      hero.castShadow = ladder.settings.castShadow;
      particles = ladder.settings.particles * (options.reducedMotion() ? 0.5 : 1);
      drift.setDensity(particles);
      pipeline.setSize(width, height, ladder.settings);
    };

    const simulate = (seconds: number) => {
      time += seconds;
      clock.advance(seconds);
      rig.introTime = Math.min(INTRO_SECONDS, rig.introTime + seconds * introRate);
      for (const listener of listeners) listener(seconds);
      planet.travel = (ground ?? clock).beats * BEAT_ANGLE;
      planet.update(seconds);
      place(seconds);
    };

    /** Everything derived from the current state: no time is consumed. */
    const place = (seconds: number) => {
      const calm = options.reducedMotion();
      const pulse = calm ? 0.3 : clock.pulse;
      uniforms.uTime.value = time;
      uniforms.uPulse.value = pulse;
      applyMood(planet.awake);
      rig.update(seconds, time, pulse, hero.motion.height, calm);
      // The first look at the planet has a little more light in its shadows.
      uniforms.uFillSky.value.multiplyScalar(1 + rig.opening * 0.35);
      uniforms.uFillGround.value.multiplyScalar(1 + rig.opening * 0.35);
      sky.moonSize = rig.moonSize;
      sky.moonRise = rig.away;
      sky.update(time, rig.camera, calm, planet.travel);
      drift.update(time, planet.travel, calm);
      hero.update(time, rig.camera);
      shark.update(time, seconds, hero.motion.height, rig.camera);
      for (const listener of placeListeners) listener(seconds);
    };

    /**
     * Screens refresh at 60, 90 or 120 Hz but the rules run at 60. The picture
     * is placed at the exact moment it is shown, so the ground never judders.
     */
    const placeBetweenSteps = () => {
      if (owed <= 1e-4) return;
      const { motion } = hero;
      const settled = { time, height: motion.height, travel: planet.travel };
      time += owed;
      planet.travel += owed * (ground ? ground.perSecond : clock.bpm / 60) * BEAT_ANGLE;
      if (!motion.grounded) {
        motion.height = Math.max(0, motion.height - motion.velocityY * UNITS_PER_PIXEL * owed);
      }
      place(0);
      time = settled.time;
      motion.height = settled.height;
      planet.travel = settled.travel;
    };

    const draw = () => {
      scene.updateMatrixWorld();
      pipeline.render(rig.away);
    };

    const advance = (seconds: number) => {
      owed += seconds;
      while (owed >= FIXED_STEP - 1e-9) {
        simulate(FIXED_STEP);
        owed -= FIXED_STEP;
      }
    };

    const loop = (now: number) => {
      frameRequest = requestAnimationFrame(loop);
      // The first timestamp can predate `start()` when the draw before was slow.
      const elapsed = Math.max(0, now - lastFrame);
      lastFrame = now;
      if (elapsed > 0 && ladder.sample(elapsed)) applyQuality();
      // After a long hitch the world continues; it does not fast-forward.
      advance(Math.min(elapsed / 1000, 0.1));
      placeBetweenSteps();
      draw();
      for (const listener of frameListeners) listener();
    };

    const stop = () => {
      running = false;
      cancelAnimationFrame(frameRequest);
    };
    disposer.onDispose(stop);

    return {
      scene,
      planet,
      hero,
      shark,
      rig,
      clock,
      uniforms,
      disposer,
      get ground() {
        return ground;
      },
      set ground(value) {
        ground = value;
      },
      get time() {
        return time;
      },
      get running() {
        return running;
      },
      get introTitle() {
        return rig.introTime < INTRO_TITLE_SECONDS;
      },
      get particles() {
        return particles;
      },
      onStep(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      onPlace(listener) {
        placeListeners.add(listener);
        return () => placeListeners.delete(listener);
      },
      onFrame(listener) {
        frameListeners.add(listener);
        return () => frameListeners.delete(listener);
      },
      start() {
        if (running) return;
        running = true;
        ladder.rest();
        lastFrame = performance.now();
        frameRequest = requestAnimationFrame(loop);
      },
      stop,
      advance,
      step(seconds) {
        stop();
        owed = 0;
        advance(seconds);
        draw();
      },
      skipIntro() {
        rig.introTime = INTRO_SECONDS;
        place(0);
      },
      hurryIntro() {
        introRate = 4.5;
      },
      playIntro() {
        introRate = 1;
        rig.introTime = 0;
        place(0);
      },
      setProgress(progress, immediate = true) {
        planet.setProgress(progress, immediate);
        place(0);
      },
      setQuality(tier) {
        ladder.pin(tier);
        applyQuality();
      },
      resize(nextWidth, nextHeight) {
        width = Math.max(1, Math.round(nextWidth));
        height = Math.max(1, Math.round(nextHeight));
        rig.resize(width, height);
        applyQuality();
        place(0);
        if (!running) draw();
      },
      getState() {
        return {
          time,
          beats: clock.beats,
          travel: planet.travel,
          awake: planet.awake,
          intro: rig.introTime,
          introTitle: rig.introTime < INTRO_TITLE_SECONDS,
          introDone: rig.introTime >= INTRO_SECONDS,
          pose: hero.pose,
          quality: { level: ladder.level, pixelRatio: renderer.getPixelRatio() },
          size: [width, height],
          running,
          render: {
            calls: renderer.info.render.calls,
            triangles: renderer.info.render.triangles,
            geometries: renderer.info.memory.geometries,
            textures: renderer.info.memory.textures
          }
        };
      },
      dispose() {
        listeners.clear();
        placeListeners.clear();
        frameListeners.clear();
        scene.clear();
        disposer.dispose();
      }
    };
  } catch (error) {
    disposer.dispose();
    throw error;
  }
};
