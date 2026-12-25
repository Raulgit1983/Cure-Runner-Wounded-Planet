import { Vector3 } from 'three';
import { audioCueBus } from '@/game/services/audio/audioCueBus';
import { getSharedAudioOutput } from '@/game/services/audio/sharedAudioOutput';
import { createPlanetMusic, type PlanetMusic } from './audio/planetMusic';
import { INTRO_SECONDS } from './camera/cameraRig';
import { PLANET_RADIUS } from './content/worldConfig';
import { clamp01, smoothstep } from './core/random';
import { createAutopilot, type Autopilot } from './game/autopilot';
import { createRunModel, type Direction, type RunEvent, type RunModel } from './game/runModel';
import { createPlanetHud } from './hud/createPlanetHud';
import { createEffects } from './play/effects';
import { createHazardField } from './play/hazardField';
import { createNoteField } from './play/noteField';
import type { PlanetRuntime } from './runtime';

/**
 * The game on top of the world: feeds taps to the run model and turns what
 * happens there into light, movement, sound and numbers. No rules live here.
 */
export type SessionPhase = 'intro' | 'running' | 'landing' | 'finale' | 'end';

export interface SessionState {
  phase: SessionPhase;
  paused: boolean;
  light: number;
  lit: number;
  notes: number;
  inARow: number;
  bestInARow: number;
  hits: number;
  shield: boolean;
  movement: number;
  /** Seconds until the next hazard arrives, or null. */
  nextHazard: number | null;
  autoplay: boolean;
}

export interface PlanetSession {
  press(): void;
  release(): void;
  /** Stops time and shows the panel. Ignored on the end card. */
  pause(): void;
  resume(): void;
  readonly paused: boolean;
  /** Whether a pause panel makes sense right now. */
  readonly canPause: boolean;
  autoplay(on: boolean): void;
  getState(): SessionState;
  dispose(): void;
}

export interface SessionOptions {
  layer: HTMLElement;
  reducedMotion: () => boolean;
  leave: () => void;
  /** After a button took the keyboard focus and the game goes on. */
  resumed: () => void;
}

const FINALE_BPM = 96;
const FINALE_BEAT = 60 / FINALE_BPM;
/**
 * Seconds into the finale. The camera leaves the hero, rests half way while
 * Tiburoncín circles him, and goes on out; then one wave of light runs from the
 * hero to the far side, climbs the roots, and lets the words appear.
 */
const HALF_WAY = { from: 0.7, to: 2.5, at: 0.46 };
const ALL_OUT = { from: 3.5, to: 5.6 };
const LOOP = { from: 1.5, to: 3.7 };
const WAVE = { from: 3.7, to: 6 };
const ROOTS_FROM = 5.3;
const ROOTS_EVERY = 5;
const SPIRAL = { from: 5.1, to: 7 };
const LINE_AT = 6.1;
const CARD_AT = 8.4;
/** How much larger the hero is drawn from far away, as on a tiny planet. */
const FAR_SCALE = 1.25;
/** Beyond this angle from the hero a light is out of his sight, in radians. */
const IN_SIGHT = 0.75;
/** The opening: a slow turn with the biggest hub in front, faintly breathing. */
const OPENING_SPIN = { from: 0.06, perSecond: 0.045 };
const OPENING_NOTES = 10;
const FINALE_NOTES = 34;
/** Way back down to the hero for another lap. */
const RETURN_SECONDS = 2.4;
const HINT_SECONDS = 9;
const FIRST_SEED = 7;

export const createPlanetSession = (runtime: PlanetRuntime, options: SessionOptions): PlanetSession => {
  const { planet, hero, shark, rig, clock, uniforms, disposer } = runtime;
  const { layout } = planet;
  const total = layout.lightCount;
  const lights: Direction[] = [];
  for (const panel of layout.panels) lights[panel.light] = panel.centre;
  for (const hub of layout.hubs) lights[hub.light] = hub.direction;

  const notes = createNoteField(uniforms, disposer);
  const hazards = createHazardField(planet, uniforms, disposer);
  const effects = createEffects(planet, uniforms, disposer);
  runtime.scene.add(notes.node, effects.node);

  let laps = 0;
  const newRun = () =>
    // The first lap is always the same one, so it can be learned.
    createRunModel({ lights, seed: FIRST_SEED + laps * 101, startBeats: clock.beats });
  let model: RunModel = newRun();
  let phase: SessionPhase = 'intro';
  let paused = false;
  let pilot: Autopilot | null = null;
  let finaleTime = 0;
  let returning = 0;
  let hintTime = 0;
  let cheer = 0;
  let speed = 0;
  let nudge = 0;
  let rippleIn = 0;
  let music: PlanetMusic | null = null;
  const at = new Vector3();
  const heart = layout.hubs.reduce((best, hub) => (hub.radius > best.radius ? hub : best), layout.hubs[0]);
  /** Height of the little hops of joy, on the beat: two, then a rest. */
  const hop = (calm: boolean) => {
    const beat = Math.max(0, finaleTime - 0.3) / FINALE_BEAT;
    if (calm) return 0.08 * Math.sin(beat * Math.PI * 0.5) ** 2;
    const inBar = beat % 4;
    if (inBar >= 2 || finaleTime < 0.3) return 0;
    const t = Math.min(1, (inBar % 1) / 0.86);
    return (inBar < 1 ? 0.36 : 0.5) * 4 * t * (1 - t);
  };
  let hopped = 0;
  const chest = () => at.set(0, PLANET_RADIUS + hero.motion.height + 0.85, 0.1);

  const hud = createPlanetHud(options.layer, {
    pause: () => session.pause(),
    resume: () => session.resume(),
    again: () => again(),
    leave: options.leave
  });
  hud.setVisible(false);
  hud.setHint(false);
  hud.hideEnd();
  hud.setLight(0, total);
  hud.setInARow(0);
  notes.spiralCount = OPENING_NOTES;

  const openSound = () => {
    if (music) return;
    const output = getSharedAudioOutput();
    if (output) music = createPlanetMusic(output.context, output.destination);
  };
  /** From a tap: the first one may be what lets the browser make sound. */
  const wakeSound = () => {
    audioCueBus.unlockFromGesture();
    openSound();
  };
  const audible = () => runtime.running && getSharedAudioOutput()?.context.state === 'running';

  const again = () => {
    wakeSound();
    laps += 1;
    // The clock kept time through the finale while the ground stood still. The
    // new lap starts from where the ground stopped, or the whole planet would
    // jump to another angle; the song is re-aimed at that beat.
    clock.sync(model.beats);
    music?.quiet();
    model = newRun();
    phase = 'intro';
    returning = RETURN_SECONDS;
    hero.motion.finished = false;
    hud.hideEnd();
    options.resumed();
    hud.setLight(0, total);
    hud.setInARow(0);
    for (let index = 0; index < total; index += 1) planet.setLight(index, 0);
    planet.garden.sleep();
  };

  const inSight = ([x, y]: Direction) =>
    x * Math.sin(planet.travel) + y * Math.cos(planet.travel) > Math.cos(IN_SIGHT);

  const wake = (light: number) => {
    // A hit may have dimmed it again while its light was on the way.
    if (phase === 'intro' || !(model.lit.has(light) || phase === 'finale')) return;
    planet.setLight(light, 1);
    const [x, y, z] = lights[light];
    planet.emitWave(Math.atan2(x, y), Math.asin(z) * PLANET_RADIUS, 0.8);
  };

  const react = (event: RunEvent) => {
    switch (event.type) {
      case 'jump':
        if (audible()) {
          audioCueBus.emit({ type: 'jump_player', intensity: event.count >= 3 ? 1.56 : event.count === 2 ? 1.4 : 1 });
        }
        if (event.count === 1) effects.dust(0, 0.45);
        else effects.dust(model.jumper.height - 0.1, 0.35);
        hud.setHint(false);
        hintTime = HINT_SECONDS;
        break;
      case 'land':
        effects.dust(0, event.power);
        nudge = Math.max(nudge, event.power * 0.35);
        break;
      case 'collect': {
        notes.locate(event.note, planet.travel, at);
        effects.sparkle(at, clamp01(event.inARow / 24));
        const { light } = event;
        if (light >= 0 && inSight(lights[light])) {
          effects.send(at, lights[light], () => wake(light));
        } else {
          // The rest of the planet wakes out of sight: here a plant answers.
          const site = planet.garden.claim(planet.travel);
          const arrive = () => {
            if (light >= 0) wake(light);
            if (site !== null && phase !== 'intro') {
              planet.garden.wake(site);
              const { angle, latitude } = planet.garden.sites[site];
              planet.emitWave(angle, (latitude * Math.PI * PLANET_RADIUS) / 180, 0.45);
            }
          };
          if (site !== null) effects.send(at, planet.garden.sites[site].direction, arrive);
          else if (light >= 0) effects.send(at, lights[light], arrive);
        }
        if (audible()) {
          const delay = ((event.note.beat - model.beats) * 60) / Math.max(30, model.tempo);
          music?.pluck(event.collected - 1, Math.min(0.2, delay), event.inARow);
        }
        if (event.inARow % 10 === 0) cheer = 1.3;
        hud.setLight(model.light * total, total);
        hud.setInARow(event.inARow);
        break;
      }
      case 'hit':
        for (const light of event.dimmed) planet.setLight(light, 0);
        effects.stumble(hero.motion.height);
        nudge = 1;
        if (audible()) music?.stumble();
        hud.setLight(model.light * total, total);
        hud.setInARow(0);
        break;
      case 'shield-ready':
        if (audible()) music?.shieldReady();
        break;
      case 'shielded':
        effects.burst(chest());
        planet.emitWave(planet.travel, 0, 0.9);
        cheer = 1;
        if (audible()) music?.shielded();
        break;
      case 'movement':
        planet.emitWave(planet.travel, 0, 1.3);
        cheer = 1.1;
        break;
      case 'complete':
        phase = 'landing';
        break;
      case 'finale':
        phase = 'finale';
        finaleTime = 0;
        rippleIn = 0;
        hopped = 0;
        hero.motion.finished = true;
        notes.spiralCount = FINALE_NOTES;
        hud.setVisible(false);
        hud.setHint(false);
        clock.setBpm(FINALE_BPM);
        for (let index = 0; index < total; index += 1) planet.setLight(index, 1);
        if (audible()) music?.finale(FINALE_BPM);
        break;
      case 'cleared':
        break;
    }
  };

  const startRunning = () => {
    phase = 'running';
    planet.spin = 0;
    if (!model.lit.has(heart.light)) planet.setLight(heart.light, 0);
    hintTime = 0;
    model.begin();
    hud.setVisible(true);
    hud.setHint(laps === 0);
  };

  /** The first picture: his planet, its largest hub just alive, a few notes. */
  const open = () => {
    const { opening } = rig;
    const turned = OPENING_SPIN.from + rig.introTime * OPENING_SPIN.perSecond;
    planet.spin = (turned - planet.travel) * opening;
    const pulse = options.reducedMotion() ? 0.5 : clock.pulse;
    planet.setLight(heart.light, (0.5 + 0.3 * pulse) * smoothstep(0.2, 0.8, opening));
    notes.spiral = 0.8 * smoothstep(0.45, 1, opening);
  };

  /** One wave from the hero to the far side; then light keeps climbing. */
  const shine = (calm: boolean) => {
    const glory = uniforms.uGlory.value;
    const t = clamp01((finaleTime - WAVE.from) / (WAVE.to - WAVE.from));
    glory.x = (t * 0.7 + smoothstep(0, 1, t) * 0.3) * (Math.PI + 0.6);
    glory.y = smoothstep(WAVE.from, WAVE.from + 0.5, finaleTime);
    glory.w = Math.sin(Math.PI * Math.min(1, t * 1.04)) ** 0.6 * (calm ? 0.4 : 1);
    const climbing = finaleTime - ROOTS_FROM;
    glory.z = climbing < 0 ? -1 : -0.3 + ((climbing % ROOTS_EVERY) / ROOTS_EVERY) * 2.4;
    if (t > 0.1) planet.garden.wakeAll();
  };

  const step = (seconds: number) => {
    if (phase === 'intro') {
      if (returning > 0) {
        returning = Math.max(0, returning - seconds);
        rig.pullBack = returning / RETURN_SECONDS;
        if (returning === 0) startRunning();
      } else if (rig.introTime >= INTRO_SECONDS) {
        startRunning();
      }
    }

    pilot?.steer(model);
    for (const event of model.step(seconds)) react(event);

    const { motion } = hero;
    const { jumper } = model;
    const calm = options.reducedMotion();
    const celebrating = phase === 'finale' || phase === 'end';
    motion.height = celebrating ? hop(calm) : jumper.height;
    motion.velocityY = jumper.velocityY;
    motion.grounded = jumper.grounded;
    motion.hitLockSeconds = model.hitLock;
    motion.landingLockSeconds = model.landingLock;
    runtime.ground = { beats: model.beats, perSecond: model.tempo / 60 };

    if (celebrating) {
      finaleTime += seconds;
      // The song goes on over a planet that has come to rest.
      clock.setBpm(FINALE_BPM);
      rig.pullBack =
        HALF_WAY.at * smoothstep(HALF_WAY.from, HALF_WAY.to, finaleTime) +
        (1 - HALF_WAY.at) * smoothstep(ALL_OUT.from, ALL_OUT.to, finaleTime);
      shark.loop = calm ? 0 : clamp01((finaleTime - LOOP.from) / (LOOP.to - LOOP.from));
      shine(calm);
      // A puff every time he touches the ground, while he is close enough.
      if (hopped > 0.02 && motion.height <= 0.02 && rig.pullBack < 0.6 && !calm) effects.dust(0, 0.4);
      hopped = motion.height;
      rippleIn -= seconds;
      if (rippleIn <= 0) {
        rippleIn = (60 / FINALE_BPM) * 4;
        planet.emitWave(planet.travel, 0, calm ? 0.5 : 1.1);
      }
      if (finaleTime >= LINE_AT && finaleTime - seconds < LINE_AT) hud.showFinaleLine();
      if (finaleTime >= CARD_AT && phase === 'finale') {
        phase = 'end';
        hud.showEnd({ notes: model.collected, inARow: model.bestInARow });
      }
    } else {
      clock.setBpm(model.tempo);
      if (phase === 'running') clock.sync(model.beats);
    }

    if (hintTime < HINT_SECONDS && phase === 'running') {
      hintTime += seconds;
      if (hintTime >= HINT_SECONDS) hud.setHint(false);
    }
    cheer = Math.max(0, cheer - seconds);
    nudge *= Math.exp(-seconds * 9);
    const pace = phase === 'running' ? 0.25 + model.movement * 0.3 : 0;
    speed += (pace - speed) * (1 - Math.exp(-seconds * 1.2));
    rig.speed = speed;
    rig.nudge = calm ? 0 : nudge;
    shark.cheer += ((cheer > 0 ? 0.75 : 0) - shark.cheer) * (1 - Math.exp(-seconds * 5));
    const guarding = model.shield && phase === 'running';
    shark.closeness += ((guarding ? 1 : 0) - shark.closeness) * (1 - Math.exp(-seconds * 3.4));
    effects.shield = guarding ? 1 : 0;
    const solid = model.invulnerable > 0.15 ? 0.86 : 1;
    hero.opacity += (solid - hero.opacity) * (1 - Math.exp(-seconds * 10));
    notes.spiral =
      phase === 'finale' || phase === 'end'
        ? smoothstep(SPIRAL.from, SPIRAL.to, finaleTime)
        : phase === 'intro' && returning > 0
          ? Math.min(notes.spiral, smoothstep(0.35, 1, returning / RETURN_SECONDS))
          : 0;
    if (phase === 'intro' && returning === 0 && laps === 0) open();
    const { uGlory } = uniforms;
    if (phase === 'intro' && laps > 0) uGlory.value.y = Math.min(uGlory.value.y, returning / RETURN_SECONDS);
    if (phase === 'running') uGlory.value.set(0, 0, -1, 0);
    const far = 1 + FAR_SCALE * Math.max(rig.opening, smoothstep(0, 1, rig.pullBack));
    hero.scale = far;
    shark.scale = far;
  };

  const place = (seconds: number) => {
    effects.density = runtime.particles;
    effects.calm = options.reducedMotion();
    notes.update(
      model.course.notes,
      planet.travel,
      uniforms.uTime.value,
      uniforms.uPulse.value,
      rig.camera,
      options.reducedMotion()
    );
    hazards.update(
      model.course.hazards,
      seconds,
      phase === 'landing' ? 0.02 : phase === 'finale' ? clamp01(0.02 + finaleTime / 0.7) : 0
    );
    effects.update(seconds, hero.motion.height);
  };

  const frame = () => {
    if (!music || paused || !audible()) return;
    music.frame({
      time: runtime.time,
      beats: clock.beats,
      tempo: clock.bpm,
      light: phase === 'finale' || phase === 'end' ? 1 : model.light,
      resting: phase === 'landing' || phase === 'finale' || phase === 'end'
    });
  };

  const offs = [runtime.onStep(step), runtime.onPlace(place), runtime.onFrame(frame)];

  const session: PlanetSession = {
    get paused() {
      return paused;
    },
    get canPause() {
      return phase !== 'end';
    },
    press() {
      if (paused) return;
      wakeSound();
      if (phase === 'intro') runtime.hurryIntro();
      else model.press();
    },
    release() {
      model.release();
    },
    pause() {
      if (paused || phase === 'end') return;
      paused = true;
      model.release();
      music?.quiet();
      runtime.stop();
      hud.setPaused(true);
    },
    resume() {
      if (!paused) return;
      paused = false;
      wakeSound();
      hud.setPaused(false);
      options.resumed();
      runtime.start();
    },
    autoplay(on) {
      pilot = on ? createAutopilot() : null;
      if (!on) model.release();
    },
    getState() {
      const next = model.course.hazards.find((hazard) => hazard.beat > model.beats);
      return {
        phase,
        paused,
        light: model.light,
        lit: model.lit.size,
        notes: model.collected,
        inARow: model.inARow,
        bestInARow: model.bestInARow,
        hits: model.hits,
        shield: model.shield,
        movement: model.movement,
        nextHazard: next ? ((next.beat - model.beats) * 60) / Math.max(1, model.tempo) : null,
        autoplay: pilot !== null
      };
    },
    dispose() {
      for (const off of offs) off();
      const ending = music;
      music = null;
      ending?.quiet();
      // The context belongs to the app; leave it without a click.
      if (ending) window.setTimeout(() => ending.dispose(), 220);
      hud.dispose();
    }
  };
  // The tap that opened the scene already allowed sound: the song starts now.
  openSound();
  return session;
};
