import { Group, ImageLoader, Scene, TextureLoader, WebGLRenderer, type Texture } from 'three';
import type { PlayableCharacterId } from '@/game/content/playableCharacters';
import { createCameraRig, INTRO_SECONDS, INTRO_TITLE_SECONDS } from './camera/cameraRig';
import { createHero, createShark } from './characters';
import { FIXED_STEP } from './content/worldConfig';
import type { ChapterId, ChapterModule, GroundDrive, HeroActor, Kit, Stage, World, WorldCues, WorldFrame } from './contracts';
import { createBeatClock } from './core/beatClock';
import { createQualityLadder, type QualityTier } from './core/qualityLadder';
import { createDissolve } from './play/dissolve';
import { UNITS_PER_PIXEL } from './game/jumpPhysics';
import { createDisposer, type Disposer } from './render/disposer';
import { createPencilTextures } from './render/pencilTextures';
import { createPipeline } from './render/pipeline';
import { createWorldUniforms, resetWorldUniforms, type WorldUniforms } from './render/worldUniforms';

/**
 * The stage: renderer, camera, clock and the two who are always there. It knows
 * how to put one world up and take it down again, and nothing about any of them.
 */
export interface Ledger {
  geometries: number;
  textures: number;
  programs: number;
}

export interface RuntimeState {
  time: number;
  beats: number;
  travel: number;
  awake: number;
  intro: number;
  introDone: boolean;
  pose: string;
  quality: { level: number; pixelRatio: number };
  size: [number, number];
  running: boolean;
  render: { calls: number; triangles: number; geometries: number; textures: number };
}

/** What plays on the stage: fixed steps, placements and live pictures. */
export interface Player {
  step(seconds: number): void;
  place(seconds: number): void;
  frame(): void;
}

export interface JourneyRuntime extends Stage {
  readonly uniforms: WorldUniforms;
  /** For things of the mounted chapter. It dies with it. */
  readonly kit: Kit;
  /** Whoever plays; only the flow sets it. */
  player: Player | null;
  /** Downloads what a chapter shows, before anything is built. */
  prepare(chapter: ChapterModule): Promise<void>;
  /** Takes the old world down, then builds the new one. */
  mount(id: ChapterId, chapter: ChapterModule): Promise<void>;
  /** Compiles the shaders and draws once behind the veil. */
  warm(): Promise<void>;
  unmount(): void;
  setHero(id: PlayableCharacterId): Promise<void>;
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
  /** The title belongs on the picture right now. */
  readonly introTitle: boolean;
  readonly introDone: boolean;
  setProgress(progress: number, immediate?: boolean): void;
  setQuality(tier: QualityTier | null): void;
  resize(width: number, height: number): void;
  ledger(): Ledger;
  getState(): RuntimeState;
  dispose(): void;
}

export interface RuntimeOptions {
  canvas: HTMLCanvasElement;
  character: PlayableCharacterId;
  reducedMotion: () => boolean;
}

/** Pictures first, so that a download that fails is told apart from a device that cannot. */
export const preloadDrawings = async (urls: readonly string[]) => {
  await Promise.all(urls.map((url) => new ImageLoader().loadAsync(url)));
};

const deviceMemory = () => (navigator as Navigator & { deviceMemory?: number }).deviceMemory;

/** Phones that say they are small start one or two steps down the ladder. */
const guessLevel = () => {
  const memory = deviceMemory();
  if (memory !== undefined && memory <= 2) return 3;
  if (memory !== undefined && memory <= 4) return 1;
  // Phones that never say how much they have (all iPhones) skip the top step.
  if (memory === undefined && window.matchMedia('(pointer: coarse)').matches) return 1;
  return 0;
};

export const createJourneyRuntime = async (options: RuntimeOptions): Promise<JourneyRuntime> => {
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
    const pencil = createPencilTextures(anisotropy);
    disposer.add(pencil.detail);
    disposer.add(pencil.patina);
    const uniforms = createWorldUniforms(pencil);
    const createKit = (owner: Disposer): Kit => ({
      uniforms,
      disposer: owner,
      anisotropy,
      detail: (deviceMemory() ?? 8) <= 2 ? 'light' : 'full',
      async loadTexture(url): Promise<Texture> {
        return owner.add(await new TextureLoader().loadAsync(url));
      }
    });

    let heroDisposer = createDisposer();
    disposer.onDispose(() => heroDisposer.dispose());
    const [firstHero, shark] = await Promise.all([
      createHero(options.character, createKit(heroDisposer)),
      createShark(createKit(disposer))
    ]);
    let hero: HeroActor = firstHero;

    const scene = new Scene();
    const rig = createCameraRig();
    scene.add(hero.node, shark.node);

    let world: World | null = null;
    let chapterDisposer = createDisposer();
    disposer.onDispose(() => chapterDisposer.dispose());
    let kit = createKit(chapterDisposer);
    let beatAngle = (Math.PI * 2) / 30;
    /** Stands in while no world is up, so nothing has to ask. */
    const nowhere = new Group();
    const currentWorld = () => {
      if (!world) throw new Error('No world is mounted.');
      return world;
    };

    const pipeline = createPipeline(renderer, scene, rig.camera, uniforms);
    disposer.onDispose(() => pipeline.dispose());
    const clock = createBeatClock();
    const ladder = createQualityLadder(guessLevel());
    let player: Player | null = null;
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

    const applyQuality = () => {
      hero.castShadow = ladder.settings.castShadow;
      particles = ladder.settings.particles * (options.reducedMotion() ? 0.5 : 1);
      world?.setDetail(ladder.settings.detail);
      pipeline.setSize(width, height, ladder.settings);
    };

    const simulate = (seconds: number) => {
      time += seconds;
      clock.advance(seconds);
      rig.introTime = Math.min(INTRO_SECONDS, rig.introTime + seconds * introRate);
      if (!world) return;
      player?.step(seconds);
      world.travel = (ground?.beats ?? 0) * beatAngle;
      world.update(seconds);
      place(seconds);
    };

    const cues: WorldCues = { finale: -1, hazardIn: Infinity, inARow: 0 };
    const frame: WorldFrame = {
      time: 0, seconds: 0, pulse: 0, calm: false, particles: 1, heroHeight: 0, heroId: hero.id, beats: 0, meter: 4, cues, rig
    };

    /** Everything derived from the current state: no time is consumed. */
    const place = (seconds: number) => {
      if (!world) return;
      const calm = options.reducedMotion();
      const pulse = calm ? 0.3 : clock.pulse;
      uniforms.uTime.value = time;
      uniforms.uPulse.value = pulse;
      rig.update(seconds, time, pulse, hero.motion.height, calm);
      frame.time = time;
      frame.seconds = seconds;
      frame.pulse = pulse;
      frame.calm = calm;
      frame.particles = particles;
      frame.heroHeight = hero.motion.height;
      frame.heroId = hero.id;
      frame.beats = clock.beats;
      world.place(frame);
      hero.update(time, seconds, rig.camera, calm);
      shark.update(time, seconds, hero.motion.height, rig.camera, calm);
      player?.place(seconds);
    };

    /**
     * Screens refresh at 60, 90 or 120 Hz but the rules run at 60. The picture
     * is placed at the exact moment it is shown, so the ground never judders.
     */
    const placeBetweenSteps = () => {
      if (owed <= 1e-4 || !world) return;
      const { motion } = hero;
      const { height: settledHeight, beats: settledBeats } = motion;
      const settledTime = time;
      const settledTravel = world.travel;
      time += owed;
      world.travel += owed * (ground?.perSecond ?? 0) * beatAngle;
      motion.beats += owed * (ground?.perSecond ?? 0);
      if (!motion.grounded && motion.velocityY !== 0) {
        motion.height = Math.max(motion.floor, motion.height - motion.velocityY * UNITS_PER_PIXEL * owed);
      }
      place(0);
      time = settledTime;
      motion.height = settledHeight;
      motion.beats = settledBeats;
      world.travel = settledTravel;
    };

    const draw = () => {
      if (!world) return;
      scene.updateMatrixWorld();
      pipeline.render(rig.away);
    };

    const picture = createDissolve(options.canvas);
    disposer.onDispose(() => picture.dispose());
    const dissolve = (seconds: number) => {
      // Only while somebody watches: stepping by hand needs no fades.
      if (!world || document.hidden) return;
      draw();
      picture.from(seconds);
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
      player?.frame();
    };

    const stop = () => {
      running = false;
      cancelAnimationFrame(frameRequest);
    };
    disposer.onDispose(stop);

    const setGround = (value: GroundDrive | null) => {
      ground = value;
    };
    const unmount = () => {
      player = null;
      if (world) scene.remove(world.node);
      scene.add(nowhere);
      world = null;
      chapterDisposer.dispose();
      chapterDisposer = createDisposer();
      kit = createKit(chapterDisposer);
      resetWorldUniforms(uniforms);
      ground = null;
      Object.assign(cues, { finale: -1, hazardIn: Infinity, inARow: 0 });
      clock.sync(0);
      rig.pullBack = rig.speed = rig.nudge = rig.entry = rig.approach = 0;
      rig.setShot(null);
      shark.loop = shark.cheer = shark.closeness = 0;
      shark.scale = hero.scale = hero.opacity = 1;
      Object.assign(hero.motion, {
        height: 0, floor: 0, jumps: 0, energy: 1, velocityY: 0, grounded: true, hitLockSeconds: 0, landingLockSeconds: 0, finished: false, beats: 0, pace: 0
      });
    };

    const runtime: JourneyRuntime = {
      uniforms,
      rig,
      clock,
      shark,
      cues,
      get kit() {
        return kit;
      },
      get world() {
        return currentWorld();
      },
      get hero() {
        return hero;
      },
      get player() {
        return player;
      },
      set player(value) {
        player = value;
      },
      get ground() {
        return ground;
      },
      set ground(value) {
        setGround(value);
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
      get introDone() {
        return rig.introTime >= INTRO_SECONDS;
      },
      get particles() {
        return particles;
      },
      prepare: (chapter) => preloadDrawings(chapter.drawings),
      async mount(_id, chapter) {
        unmount();
        const owner = chapterDisposer;
        const made = await chapter.createWorld(kit);
        // Closed, or sent elsewhere, while this one was being built.
        if (owner !== chapterDisposer) throw new Error('This world is no longer wanted.');
        world = made;
        beatAngle = (Math.PI * 2) / chapter.music.written.beatsPerLap;
        scene.remove(nowhere);
        scene.add(made.node);
        if (chapter.shot) rig.setShot(chapter.shot);
        frame.meter = chapter.music.written.meter;
        clock.setBpm(chapter.music.written.bpm);
        applyQuality();
      },
      async warm() {
        place(0);
        await renderer.compileAsync(scene, rig.camera);
        draw();
        ladder.rest();
      },
      unmount,
      async setHero(id) {
        if (hero.id === id) return;
        const owner = createDisposer();
        const next = await createHero(id, createKit(owner));
        const wanted = heroDisposer;
        Object.assign(next.motion, hero.motion);
        next.scale = hero.scale;
        next.castShadow = hero.castShadow;
        scene.remove(hero.node);
        scene.add(next.node);
        hero = next;
        heroDisposer = owner;
        wanted.dispose();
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
        world?.setProgress(progress, immediate);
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
      dissolve,
      ledger: () => ({
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        programs: renderer.info.programs?.length ?? 0
      }),
      getState() {
        return {
          time,
          beats: clock.beats,
          travel: world?.travel ?? 0,
          awake: world?.awake ?? 0,
          intro: rig.introTime,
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
        player = null;
        scene.clear();
        disposer.dispose();
      }
    };
    return runtime;
  } catch (error) {
    disposer.dispose();
    throw error;
  }
};
