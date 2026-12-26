import { Group, ImageLoader, Scene, TextureLoader, Vector3, WebGLRenderer, type Texture } from 'three';
import type { PlayableCharacterId } from '@/game/content/playableCharacters';
import { createFarSide, type FarShot } from './camera/farSide';
import { createCameraRig, INTRO_SECONDS, INTRO_TITLE_SECONDS } from './camera/cameraRig';
import { createVoyage } from './camera/voyage';
import { createHero, createShark } from './characters';
import { FIXED_STEP } from './content/worldConfig';
import type { ChapterId, ChapterModule, GroundDrive, HeroActor, Kit, Mark, Stage, World, WorldCues, WorldFrame } from './contracts';
import { createBeatClock } from './core/beatClock';
import { createQualityLadder, type QualityTier } from './core/qualityLadder';
import { createDissolve, createPushIn } from './play/dissolve';
import { UNITS_PER_PIXEL } from './game/jumpPhysics';
import { ENDING } from './run/ending';
import { createDisposer, type Disposer } from './render/disposer';
import { letGo } from './render/letGo';
import { createPencilTextures } from './render/pencilTextures';
import { createPipeline, type Pipeline } from './render/pipeline';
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
  /** Settles when nothing of the old world is on screen any more. */
  readonly outOfSight: Promise<void>;
  /** Takes the old world down, then builds the new one. */
  mount(id: ChapterId, chapter: ChapterModule): Promise<void>;
  /** Compiles the shaders and draws once behind the veil. */
  warm(): Promise<void>;
  unmount(): void;
  setHero(id: PlayableCharacterId): Promise<void>;
  /**
   * Leaves for another world: from here on the film between worlds is on
   * screen, whatever else is loaded or taken down, until `start` after `mount`.
   * False if it cannot be shown; the flow then closes its veil as before.
   */
  depart(from: ChapterId, to: ChapterId, lit: readonly ChapterId[]): boolean;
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
  /** DEV only: what the scene really wrote into the picture. See the pipeline. */
  readonly measure?: Pipeline['measure'];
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

/** Places on the camera's way out that each shot passes, as shares of it. See `thinOut`. */
const WAY_OUT: Readonly<Record<FarShot, readonly number[]>> = {
  none: [],
  opening: [0, 1, 0, 0.3, 0.55, 0.8, 1],
  near: [0, 0.2, 0.4, 0.6],
  far: [0.32, 0.5, 0.75, 1],
  out: [1, 1]
};
/** Where the first half of the way out ends. */
const HALF_OUT = 0.43;

const places = (count: number) => Array.from({ length: count }, () => new Vector3());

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

    const voyage = createVoyage(createKit(disposer), options.reducedMotion);
    // Always in the scene, so its shaders are ready before it is needed.
    scene.add(voyage.node);
    /** Kept for the trail of notes between this world and the next. */
    let trail: readonly Mark[] = [];
    /** Settles when nothing of the old world is on screen any more. */
    let outOfSight: Promise<void> = Promise.resolve();
    let tellOutOfSight = () => {};
    disposer.onDispose(() => tellOutOfSight());
    let ready = false;
    let disposed = false;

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
    const onLost = () => {
      farSide.clear();
      letGo(scene);
      pipeline.dispose();
    };
    options.canvas.addEventListener('webglcontextlost', onLost);
    disposer.onDispose(() => options.canvas.removeEventListener('webglcontextlost', onLost));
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

    /** Shots from far away show a whole world: what its far side hides is left out. */
    const farSide = createFarSide();
    const wayOut = { none: [], opening: places(7), near: places(4), far: places(4), out: places(2) } satisfies Record<FarShot, Vector3[]>;
    const wayOf = (shot: FarShot) => {
      const from = wayOut[shot];
      for (let i = 0; i < from.length; i += 1) rig.onTheWay(WAY_OUT[shot][i], from[i]);
      // To and from another world the camera goes on, straight back.
      if (shot === 'opening' || shot === 'out') from[1].multiplyScalar(1.6);
      // And it can leave from anywhere: from the entry card, for example.
      if (shot === 'opening') from[2].copy(rig.camera.position);
      return from;
    };
    const thinOut = () => {
      if (!world) return;
      const { away } = rig;
      const travelling = voyage.phase === 'leaving' || voyage.phase === 'arriving';
      const shot: FarShot = away <= 0 ? 'none' : rig.opening > 0 || (travelling && away < 0.999) ? 'opening' : away > 0.999 ? 'out' : away > HALF_OUT ? 'far' : 'near';
      farSide.update(world.ground, shot, wayOf(shot));
      if (shot !== 'none') return;
      // The ground has come to rest and the camera is about to leave: from the
      // ending, where a calm one cuts, or from the entry card to another world.
      if (cues.finale >= ENDING.still) farSide.prepare(world.ground, options.reducedMotion() ? 'out' : 'near', wayOf(options.reducedMotion() ? 'out' : 'near'));
      else if (rig.entry === 1) farSide.prepare(world.ground, 'opening', wayOf('opening'));
    };

    const applyQuality = () => {
      hero.castShadow = ladder.settings.castShadow;
      particles = ladder.settings.particles * (options.reducedMotion() ? 0.5 : 1);
      world?.setDetail(ladder.settings.detail);
      uniforms.uPlain.value = ladder.settings.detail;
      pipeline.setSize(width, height, ladder.settings);
    };

    const simulate = (seconds: number) => {
      time += seconds;
      clock.advance(seconds);
      // The opening waits until the camera is there.
      if (voyage.phase !== 'arriving') rig.introTime = Math.min(INTRO_SECONDS, rig.introTime + seconds * introRate);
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
      const travelling = voyage.phase === 'leaving' || voyage.phase === 'arriving';
      // Seen from outside, the far side of the world must be there too.
      if (voyage.phase === 'leaving' && rig.pullBack === 0) rig.pullBack = 0.01;
      rig.update(seconds, time, pulse, hero.motion.height, calm);
      const { scale } = hero;
      const { closeness, scale: sharkScale } = shark;
      if (travelling) voyage.shoot(seconds, rig.camera, hero, shark);
      frame.time = time;
      frame.seconds = seconds;
      frame.pulse = pulse;
      frame.calm = calm;
      frame.particles = particles;
      frame.heroHeight = hero.motion.height;
      frame.heroId = hero.id;
      frame.beats = clock.beats;
      world.place(frame);
      thinOut();
      hero.update(time, seconds, rig.camera, calm);
      shark.update(time, seconds, hero.motion.height, rig.camera, calm);
      player?.place(seconds);
      if (travelling) {
        // Lent for this picture only: whoever plays goes on from his own values.
        hero.scale = scale;
        shark.scale = sharkScale;
        shark.closeness = closeness;
      }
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
      const filming = voyage.phase === 'flying';
      if (!world && !filming) return;
      scene.updateMatrixWorld();
      pipeline.render(filming || voyage.phase !== 'off' ? 1 : rig.away);
    };
    const film = (seconds: number) => {
      time += seconds;
      voyage.fly(seconds, time, rig.camera, hero, shark);
      hero.update(time, seconds, rig.camera, options.reducedMotion());
      shark.update(time, seconds, hero.motion.height, rig.camera, options.reducedMotion());
      draw();
    };

    const pushIn = createPushIn(options.canvas, options.reducedMotion);
    const picture = createDissolve(options.canvas);
    disposer.onDispose(() => picture.dispose());
    const dissolve = (seconds: number) => {
      // Only while somebody watches: stepping by hand needs no fades.
      if (!world || document.hidden) return;
      draw();
      picture.from(seconds);
    };

    /** The voyage goes from one part to the next, right after a picture. */
    const turnPage = () => {
      const soft = options.reducedMotion() ? 0.8 : 0.45;
      if (!voyage.done) return;
      if (voyage.phase === 'leaving') {
        picture.from(soft);
        voyage.takeOff();
        if (world) world.node.visible = false;
        film(0);
        tellOutOfSight();
      } else if (voyage.phase === 'flying' && world) {
        picture.from(soft);
        world.node.visible = true;
        voyage.arrive();
        rest();
        place(0);
        draw();
      } else if (voyage.phase === 'arriving') {
        voyage.finish(shark);
        if (!running) stop();
      }
    };

    /** The next world is built, whoever sent for it: the film may end. */
    const comeDown = () => {
      voyage.land();
      pushIn.stop();
    };

    const advance = (seconds: number) => {
      if (voyage.phase === 'flying') {
        if (ready) comeDown();
        film(seconds);
        turnPage();
        return;
      }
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
      // Building a world stops the pictures; that says nothing about the device.
      if (elapsed > 0 && voyage.phase === 'off' && ladder.sample(elapsed)) applyQuality();
      // After a long hitch the world continues; it does not fast-forward.
      advance(Math.min(elapsed / 1000, 0.1));
      if (voyage.phase === 'flying') return;
      placeBetweenSteps();
      draw();
      player?.frame();
      turnPage();
    };
    const keepLooping = () => {
      cancelAnimationFrame(frameRequest);
      lastFrame = performance.now();
      frameRequest = requestAnimationFrame(loop);
    };

    const stop = () => {
      running = false;
      // The film between worlds goes on while the next one is being built.
      if (voyage.phase === 'off' || disposed) cancelAnimationFrame(frameRequest);
    };
    disposer.onDispose(stop);

    /** Hero and shark as every world finds them. */
    const rest = () => {
      shark.loop = shark.cheer = shark.closeness = 0;
      shark.scale = hero.scale = hero.opacity = 1;
      Object.assign(hero.motion, {
        height: 0, floor: 0, jumps: 0, energy: 1, velocityY: 0, grounded: true, hitLockSeconds: 0, landingLockSeconds: 0, finished: false, beats: 0, pace: 0
      });
    };
    const setGround = (value: GroundDrive | null) => {
      ground = value;
    };
    const unmount = () => {
      player = null;
      farSide.clear();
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
      rig.pullBack = rig.speed = rig.nudge = rig.entry = rig.approach = rig.lean = 0;
      rig.setShot(null);
      rest();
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
      get outOfSight() {
        return outOfSight;
      },
      async prepare(chapter) {
        // The flow takes the old world down after this: not while it is seen.
        await Promise.all([preloadDrawings(chapter.drawings), outOfSight]);
      },
      depart(from, to, lit) {
        // Already out there, after a download that failed: he keeps flying.
        if (voyage.phase === 'flying') return true;
        if (!world || from === to || voyage.phase !== 'off' || renderer.getContext().isContextLost()) return false;
        ready = false;
        outOfSight = new Promise((resolve) => (tellOutOfSight = resolve));
        voyage.begin({ from, to, lit, trail });
        keepLooping();
        return true;
      },
      async mount(_id, chapter) {
        unmount();
        if (voyage.phase === 'flying') pushIn.start();
        const owner = chapterDisposer;
        const made = await chapter.createWorld(kit);
        // Closed, or sent elsewhere, while this one was being built.
        if (disposed || owner !== chapterDisposer) {
          owner.dispose();
          throw new Error('This world is no longer wanted.');
        }
        world = made;
        beatAngle = (Math.PI * 2) / chapter.music.written.beatsPerLap;
        scene.remove(nowhere);
        made.node.visible = voyage.phase !== 'flying';
        scene.add(made.node);
        if (chapter.shot) rig.setShot(chapter.shot);
        const { written } = chapter.music;
        trail = written.theme.flatMap((id) => written.phrases[id].marks).filter(({ steps }) => steps.length > 0);
        frame.meter = written.meter;
        clock.setBpm(chapter.music.written.bpm);
        applyQuality();
      },
      async warm() {
        place(0);
        await renderer.compileAsync(scene, rig.camera);
        if (disposed || !world) return;
        // Once for real, so nothing is left for the first moment of the opening.
        const filming = voyage.phase === 'flying';
        world.node.visible = true;
        draw();
        if (filming) {
          world.node.visible = false;
          film(0);
        }
        ready = true;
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
        keepLooping();
      },
      stop,
      advance,
      step(seconds) {
        stop();
        owed = 0;
        advance(seconds);
        draw();
        turnPage();
      },
      skipIntro() {
        rig.introTime = INTRO_SECONDS;
        place(0);
      },
      hurryIntro() {
        introRate = 4.5;
        voyage.hurry();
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
      measure: pipeline.measure,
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
        disposed = true;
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
