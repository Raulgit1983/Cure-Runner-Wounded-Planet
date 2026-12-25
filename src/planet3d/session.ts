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
/** Seconds into the finale. */
const PULL_BACK_FROM = 1.5;
const PULL_BACK_SECONDS = 4;
const LINE_AT = 4.2;
const CARD_AT = 7;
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
    model = newRun();
    phase = 'intro';
    returning = RETURN_SECONDS;
    hero.motion.finished = false;
    hud.hideEnd();
    options.resumed();
    hud.setLight(0, total);
    hud.setInARow(0);
    for (let index = 0; index < total; index += 1) planet.setLight(index, 0);
  };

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
        if (event.light >= 0) {
          const { light } = event;
          effects.send(at, lights[light], () => wake(light));
        }
        if (audible()) {
          const delay = ((event.note.beat - model.beats) * 60) / Math.max(30, model.tempo);
          music?.pluck(event.collected - 1, Math.min(0.2, delay), event.inARow);
        }
        if (event.inARow % 10 === 0) cheer = 1.3;
        hud.setLight(model.lit.size, total);
        hud.setInARow(event.inARow);
        break;
      }
      case 'hit':
        for (const light of event.dimmed) planet.setLight(light, 0);
        effects.stumble(hero.motion.height);
        nudge = 1;
        if (audible()) music?.stumble();
        hud.setLight(model.lit.size, total);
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
        hero.motion.finished = true;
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
    hintTime = 0;
    model.begin();
    hud.setVisible(true);
    hud.setHint(laps === 0);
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
    motion.height = jumper.height;
    motion.velocityY = jumper.velocityY;
    motion.grounded = jumper.grounded;
    motion.hitLockSeconds = model.hitLock;
    motion.landingLockSeconds = model.landingLock;
    runtime.ground = { beats: model.beats, perSecond: model.tempo / 60 };

    const calm = options.reducedMotion();
    if (phase === 'finale' || phase === 'end') {
      finaleTime += seconds;
      // The song goes on over a planet that has come to rest.
      clock.setBpm(FINALE_BPM);
      rig.pullBack = clamp01((finaleTime - PULL_BACK_FROM) / PULL_BACK_SECONDS);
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
      if (finaleTime < 3.4) cheer = Math.max(cheer, 0.6);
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
        ? smoothstep(1.2, 4.5, finaleTime)
        : phase === 'intro' && returning > 0
          ? Math.min(notes.spiral, smoothstep(0.35, 1, returning / RETURN_SECONDS))
          : 0;
  };

  const place = (seconds: number) => {
    effects.density = runtime.particles;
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
