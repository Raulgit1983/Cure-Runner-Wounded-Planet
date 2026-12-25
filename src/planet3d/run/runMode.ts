import { Vector3 } from 'three';
import { audioCueBus } from '@/game/services/audio/audioCueBus';
import type { ChapterMode, CourseHazard, Direction, ModeHost, ModeState, WrittenPhrase } from '../contracts';
import { PLANET_RADIUS } from '../content/worldConfig';
import { clamp01, smoothstep } from '../core/random';
import { createAutopilot, type Autopilot } from '../game/autopilot';
import { phraseBeats, soundingOf } from '../game/notation';
import { createRunModel, type RunEvent, type RunModel } from '../game/runModel';
import { createRunBar } from '../hud/runBar';
import { createNoteField, createStaffHud } from '../notation';
import { createEffects } from '../play/effects';
import { createSongMemory } from '../scores/songMemory';

/**
 * The game on top of a world: feeds taps to the run model and turns what
 * happens there into light, movement, sound and marks on paper. No rules live
 * here, and no words: the flow around it owns the screens.
 */
export type RunPhase = 'waiting' | 'running' | 'landing' | 'finale' | 'end';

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
/** The opening: a slow turn with the brightest light in front, breathing. */
const OPENING_SPIN = { from: 0.06, perSecond: 0.045 };
const OPENING_NOTES = 10;
const FINALE_NOTES = 34;
/** Way back down to the hero for another lap. */
const RETURN_SECONDS = 2.4;
/** From the entry screen to the running camera, and to full speed. */
const SET_OFF_SECONDS = 1.3;
const HINT_SECONDS = 9;
/** One tap brings the words sooner, once the light has begun to spread. */
const HURRY_AFTER = 2;
const HURRY = 5;
/** The found object rests here, in the hero's own frame. */
const FOUND = { x: 0.95, y: 1.75, z: 0.35 };

export const createRunMode = (host: ModeHost): ChapterMode => {
  const { stage, kit, chapter, layer, calm } = host;
  const { world, shark, rig, clock } = stage;
  const { uniforms } = kit;
  const { written } = chapter.music;
  const { lights, heart } = world;
  if (!chapter.run) throw new Error('This chapter has no run.');

  const notes = createNoteField(kit);
  const hazards = chapter.run.createHazards(kit, world);
  const found = chapter.run.createFound(kit);
  const effects = createEffects(world, uniforms, kit.disposer);
  world.node.add(notes.node, effects.node, found.node);
  const staff = createStaffHud();
  const bar = createRunBar(layer, () => host.pause(), staff.node);
  bar.setVisible(false);
  bar.setHint(false);
  notes.spiralCount = OPENING_NOTES;

  let laps = 0;
  const newRun = () => createRunModel({ lights, score: written, startBeats: clock.beats });
  let model: RunModel = newRun();
  let memory = createSongMemory(written);
  let phase: RunPhase = 'waiting';
  let pilot: Autopilot | null = null;
  let finaleTime = 0;
  let finaleBeat = 0;
  let hurried = false;
  let returning = 0;
  /** 1 after a finale, 0 from the pause panel: the camera never left. */
  let returnFrom = 1;
  let settingOff = 0;
  let hintTime = 0;
  let cheer = 0;
  let speed = 0;
  let nudge = 0;
  let rippleIn = 0;
  let hopped = 0;
  /** Last thing that hit him or was sent away, for the debug moments. */
  let lastHit: CourseHazard['form'] | 'shielded' | null = null;
  let phraseIndex = -1;
  /** What the staff shows: heads caught of the phrase being run. */
  const caught = new Set<number>();
  let shownPhrase: WrittenPhrase | null = null;
  let shownBar: 0 | 1 = 0;
  const at = new Vector3();
  const chest = () => at.set(0, PLANET_RADIUS + stage.hero.motion.height + 0.85, 0.1);

  const paint = () => staff.show(written, shownPhrase, shownBar, caught);

  /** Height of the little hops of joy, on the beat: two, then a rest. */
  const hop = (still: boolean) => {
    const beat = Math.max(0, clock.beats - finaleBeat);
    if (still) return 0.08 * Math.sin(beat * Math.PI * 0.5) ** 2;
    const inBar = beat % written.meter;
    if (inBar >= 2) return 0;
    const t = Math.min(1, (inBar % 1) / 0.86);
    return (inBar < 1 ? 0.36 : 0.5) * 4 * t * (1 - t);
  };

  const inSight = ([x, y]: Direction) =>
    x * Math.sin(world.travel) + y * Math.cos(world.travel) > Math.cos(IN_SIGHT);

  const wake = (light: number) => {
    // A hit may have dimmed it again while its light was on the way.
    if (phase === 'waiting' || !(model.lit.has(light) || phase === 'finale')) return;
    world.setLight(light, 1);
    const [x, y, z] = lights[light];
    world.emitWave(Math.atan2(x, y), Math.asin(z) * PLANET_RADIUS, 0.8);
  };
  /** A plant beside the path answers a light that woke out of sight. */
  const answer = (from: Vector3, light: number) => {
    const site = world.answers.claim(world.travel);
    const arrive = () => {
      if (light >= 0) wake(light);
      if (site === null || phase === 'waiting') return;
      world.answers.wake(site);
      const { angle, latitude } = world.answers.sites[site];
      world.emitWave(angle, (latitude * Math.PI * PLANET_RADIUS) / 180, 0.45);
    };
    if (site !== null) effects.send(from, world.answers.sites[site].direction, arrive);
    else if (light >= 0) effects.send(from, lights[light], arrive);
  };

  const react = (event: RunEvent) => {
    const music = host.audible() ? host.music() : null;
    switch (event.type) {
      case 'jump':
        if (music) {
          audioCueBus.emit({ type: 'jump_player', intensity: event.count >= 3 ? 1.56 : event.count === 2 ? 1.4 : 1 });
        }
        if (event.count === 1) effects.dust(model.jumper.floor, 0.45);
        else effects.dust(model.jumper.height - 0.1, 0.35);
        bar.setHint(false);
        hintTime = HINT_SECONDS;
        break;
      case 'land':
        effects.dust(model.jumper.floor, event.power);
        nudge = Math.max(nudge, event.power * 0.35);
        break;
      case 'collect': {
        const { note } = event;
        notes.locate(note, world.travel, at);
        effects.sparkle(at, clamp01(event.inARow / 24));
        const [light = -1] = event.lights;
        if (light >= 0 && inSight(lights[light])) effects.send(at, lights[light], () => wake(light));
        else answer(at, light);
        for (const other of event.lights.slice(1)) wake(other);
        const phrase = model.course.phrases[note.phrase]?.written;
        if (phrase) memory.caught(phrase, note.index);
        const sound = soundingOf(note, event.touch);
        if (sound) music?.note({ ...sound, midi: note.midi }, event.inARow);
        if (note.phrase === phraseIndex) {
          caught.add(note.index);
          paint();
        }
        if (event.inARow % 10 === 0) cheer = 1.3;
        bar.setLight(model.light);
        bar.setInARow(event.inARow);
        break;
      }
      case 'hit':
        lastHit = event.hazard.form;
        for (const light of event.dimmed) world.setLight(light, 0);
        effects.stumble(stage.hero.motion.height);
        nudge = 1;
        music?.cue('stumble');
        bar.setLight(model.light);
        bar.setInARow(0);
        break;
      case 'shield-ready':
        music?.cue('shield-ready');
        break;
      case 'shielded':
        lastHit = 'shielded';
        effects.burst(chest());
        world.emitWave(world.travel, 0, 0.9);
        cheer = 1;
        music?.cue('shielded');
        break;
      case 'phrase':
        phraseIndex = event.phrase.index;
        host.music()?.phrase(phraseIndex, event.phrase.start);
        shownPhrase = event.phrase.written;
        shownBar = 0;
        caught.clear();
        staff.setVisible(shownPhrase !== null);
        if (shownPhrase) paint();
        break;
      case 'passed':
        if (event.phrase.written) memory.passed(event.phrase.written);
        break;
      case 'movement':
        world.emitWave(world.travel, 0, 1.3);
        cheer = 1.1;
        break;
      case 'complete':
        phase = 'landing';
        staff.setVisible(false);
        break;
      case 'finale': {
        phase = 'finale';
        finaleTime = 0;
        hurried = false;
        rippleIn = 0;
        hopped = 0;
        stage.hero.motion.finished = true;
        notes.spiralCount = FINALE_NOTES;
        bar.setVisible(false);
        bar.setHint(false);
        for (let index = 0; index < lights.length; index += 1) world.setLight(index, 1);
        // The tune begins on the next bar line but one: a moment of heart alone.
        finaleBeat = (Math.ceil(clock.beats / written.meter) + 1) * written.meter;
        host.music()?.finale(finaleBeat, memory.ending());
        music?.cue('found');
        host.reached('finale');
        break;
      }
      case 'cleared':
        break;
    }
  };

  const startRunning = () => {
    phase = 'running';
    world.spin = 0;
    if (!model.lit.has(heart)) world.setLight(heart, 0);
    hintTime = 0;
    model.begin();
    host.music()?.begin(model.course.start, memory);
    bar.setLight(0);
    bar.setInARow(0);
    bar.setVisible(true);
    bar.setHint(laps === 0);
    phraseIndex = -1;
    // The first bar is already on paper while the heart counts in.
    shownPhrase = model.course.phrases[0]?.written ?? null;
    shownBar = 0;
    caught.clear();
    staff.setVisible(shownPhrase !== null);
    if (shownPhrase) paint();
  };

  /** The first picture: the whole world, its heart just alive, a few notes. */
  const open = () => {
    const { opening } = rig;
    const turned = OPENING_SPIN.from + rig.introTime * OPENING_SPIN.perSecond;
    world.spin = opening > 0 ? (turned - world.travel) * opening : 0;
    const pulse = calm() ? 0.5 : clock.pulse;
    world.setLight(heart, (0.5 + 0.3 * pulse) * smoothstep(0.2, 0.8, opening));
    notes.spiral = 0.8 * smoothstep(0.45, 1, opening);
  };

  /** One wave from the hero to the far side; then light keeps climbing. */
  const shine = (still: boolean) => {
    const glory = uniforms.uGlory.value;
    const t = clamp01((finaleTime - WAVE.from) / (WAVE.to - WAVE.from));
    glory.x = (t * 0.7 + smoothstep(0, 1, t) * 0.3) * (Math.PI + 0.6);
    glory.y = smoothstep(WAVE.from, WAVE.from + 0.5, finaleTime);
    glory.w = Math.sin(Math.PI * Math.min(1, t * 1.04)) ** 0.6 * (still ? 0.4 : 1);
    const climbing = finaleTime - ROOTS_FROM;
    glory.z = climbing < 0 ? -1 : -0.3 + ((climbing % ROOTS_EVERY) / ROOTS_EVERY) * 2.4;
    if (t > 0.1) world.answers.wakeAll();
  };

  const showFound = (seconds: number, still: boolean) => {
    const near = phase === 'landing' || phase === 'finale' || phase === 'end';
    found.shown += ((near ? 1 : 0) - found.shown) * (1 - Math.exp(-seconds * (near ? 4 : 8)));
    found.glow = 0.5 + 0.5 * (still ? 0.3 : clock.pulse);
  };

  const step = (seconds: number) => {
    const { hero } = stage;
    const still = calm();
    if (returning > 0) {
      returning = Math.max(0, returning - seconds);
      rig.pullBack = (returnFrom * returning) / RETURN_SECONDS;
      if (returning === 0) startRunning();
    }
    if (settingOff > 0) {
      settingOff = Math.max(0, settingOff - seconds);
      rig.entry = settingOff / SET_OFF_SECONDS;
    }

    // Nobody moves on the entry screen: the world waits for the button.
    if (phase !== 'waiting') {
      pilot?.steer(model);
      for (const event of model.step(seconds)) react(event);
    }

    const { motion } = hero;
    const { jumper } = model;
    const celebrating = phase === 'finale' || phase === 'end';
    motion.height = celebrating ? hop(still) : jumper.height;
    motion.floor = celebrating ? 0 : jumper.floor;
    motion.jumps = celebrating ? 0 : jumper.jumpsUsed;
    motion.velocityY = celebrating ? 0 : jumper.velocityY;
    motion.grounded = celebrating ? motion.height < 0.01 : jumper.grounded;
    motion.hitLockSeconds = model.hitLock;
    motion.landingLockSeconds = model.landingLock;
    motion.beats = model.beats;
    motion.pace = phase === 'waiting' ? 0 : model.tempo / written.bpm;
    const perSecond = phase === 'waiting' ? 0 : model.tempo / 60;
    stage.ground = { beats: model.beats, perSecond };

    const { cues } = stage;
    cues.finale = celebrating ? finaleTime : -1;
    cues.inARow = model.inARow;
    cues.hazardIn = phase === 'running' ? (nextHazard()?.beat ?? Infinity) - model.beats : Infinity;

    if (celebrating) {
      const before = finaleTime;
      finaleTime += seconds * (hurried && phase === 'finale' ? HURRY : 1);
      // The song goes on over a world that has come to rest.
      clock.setBpm(written.bpm);
      rig.pullBack =
        HALF_WAY.at * smoothstep(HALF_WAY.from, HALF_WAY.to, finaleTime) +
        (1 - HALF_WAY.at) * smoothstep(ALL_OUT.from, ALL_OUT.to, finaleTime);
      shark.loop = still ? 0 : clamp01((finaleTime - LOOP.from) / (LOOP.to - LOOP.from));
      shine(still);
      // A puff every time he touches the ground, while he is close enough.
      if (hopped > 0.02 && motion.height <= 0.02 && rig.pullBack < 0.6 && !still) effects.dust(0, 0.4);
      hopped = motion.height;
      rippleIn -= seconds;
      if (rippleIn <= 0) {
        rippleIn = (60 / written.bpm) * written.meter;
        world.emitWave(world.travel, 0, still ? 0.5 : 1.1);
      }
      if (finaleTime >= LINE_AT && before < LINE_AT) host.reached('line');
      if (finaleTime >= CARD_AT && phase === 'finale') {
        phase = 'end';
        host.reached('card');
      }
    } else if (phase !== 'waiting') {
      clock.setBpm(model.tempo);
      if (phase === 'running') clock.sync(model.beats);
    }

    const within = model.beats - (model.course.phrases[Math.max(0, phraseIndex)].start);
    const wantedBar = within >= written.meter - 0.25 ? 1 : 0;
    if (phase === 'running' && shownPhrase && wantedBar !== shownBar && within < phraseBeats(written) - 0.5) {
      shownBar = wantedBar;
      paint();
    }
    if (hintTime < HINT_SECONDS && phase === 'running') {
      hintTime += seconds;
      if (hintTime >= HINT_SECONDS) bar.setHint(false);
    }
    cheer = Math.max(0, cheer - seconds);
    nudge *= Math.exp(-seconds * 9);
    const pace = phase === 'running' ? 0.25 + model.movement * 0.3 : 0;
    speed += (pace - speed) * (1 - Math.exp(-seconds * 1.2));
    rig.speed = speed;
    rig.nudge = still ? 0 : nudge;
    shark.cheer += ((cheer > 0 ? 0.75 : 0) - shark.cheer) * (1 - Math.exp(-seconds * 5));
    const guarding = model.shield && phase === 'running';
    shark.closeness += ((guarding ? 1 : 0) - shark.closeness) * (1 - Math.exp(-seconds * 3.4));
    effects.shield = guarding ? 1 : 0;
    const solid = model.invulnerable > 0.15 ? 0.86 : 1;
    hero.opacity += (solid - hero.opacity) * (1 - Math.exp(-seconds * 10));
    showFound(seconds, still);

    notes.spiral = celebrating
      ? smoothstep(SPIRAL.from, SPIRAL.to, finaleTime)
      : returning > 0
        ? Math.min(notes.spiral, smoothstep(0.35, 1, returning / RETURN_SECONDS))
        : 0;
    if (phase === 'waiting' && laps === 0) open();
    const { uGlory } = uniforms;
    if (returning > 0) uGlory.value.y = Math.min(uGlory.value.y, returning / RETURN_SECONDS);
    if (phase === 'running') uGlory.value.set(0, 0, -1, 0);
    const far = 1 + FAR_SCALE * Math.max(rig.opening, smoothstep(0, 1, rig.pullBack));
    hero.scale = far;
    shark.scale = far;
  };

  const place = (seconds: number) => {
    const still = calm();
    effects.density = stage.particles;
    effects.calm = still;
    notes.update(model.course, world.travel, uniforms.uTime.value, uniforms.uPulse.value, rig.camera, still);
    hazards.update(
      model.course,
      seconds,
      phase === 'landing' ? 0.02 : phase === 'finale' ? clamp01(0.02 + finaleTime / 0.7) : phase === 'end' ? 1 : 0,
      model.beats,
      still
    );
    const { scale } = stage.hero;
    // It waits where the run ends and comes to rest beside him.
    const ahead = phase === 'landing' ? Math.max(0, model.goal - model.beats) * model.course.beatArc : 0;
    found.node.position.set((FOUND.x + ahead) * scale, PLANET_RADIUS + (FOUND.y + (1 - found.shown) * 1.4) * scale, FOUND.z * scale);
    found.node.scale.setScalar(Math.max(0.001, found.shown * scale));
    found.update(uniforms.uTime.value, seconds, rig.camera, still);
    effects.update(seconds, stage.hero.motion.height);
  };

  const nextHazard = () => model.course.hazards.find((hazard) => hazard.beat > model.beats && hazard.state === 'waiting');
  const under = (state: ModeState, ids: readonly string[]) => {
    const note = model.course.notes.find((entry) => Math.abs(entry.beat - model.beats - 1) < 0.02);
    return state.phase === 'running' && note !== undefined && ids.includes(note.symbol);
  };
  const facing = (form: CourseHazard['form']) => {
    const hazard = nextHazard();
    return phase === 'running' && hazard?.form === form && hazard.beat - model.beats < 1.6;
  };

  return {
    canPause: true,
    moments: {
      'first-note': (state) => state.collected > 0,
      eighths: (state) => under(state, ['ee']),
      sixteenths: (state) => under(state, ['ssss', 'ess', 'sse']),
      half: (state) => under(state, ['h']),
      whole: (state) => under(state, ['w', 'H']),
      rest: () => model.course.rests.some((rest) => Math.abs(rest.beat - model.beats - 1) < 0.02),
      'jump-apex': () => model.jumper.height > 1.5 && Math.abs(model.jumper.velocityY) < 60,
      low: () => facing('low'),
      high: () => facing('high'),
      ledge: () => model.course.ledges.some((ledge) => ledge.state === 'mounted' && model.beats > ledge.from + 1),
      hit: () => model.hitLock > 0.4,
      bubble: () => model.shield && shark.closeness > 0.9,
      'last-bar': () => phase === 'running' && model.course.end - model.beats < written.meter,
      found: () => phase === 'finale' && finaleTime > 0.6,
      finale: () => phase === 'finale' && finaleTime > WAVE.to - 1,
      card: () => phase === 'end'
    },
    begin() {
      if (phase !== 'waiting') return;
      rig.entry = 1;
      settingOff = SET_OFF_SECONDS;
      startRunning();
    },
    press() {
      if (phase === 'finale') hurried ||= finaleTime > HURRY_AFTER;
      else model.press();
    },
    release() {
      model.release();
    },
    step,
    place,
    frame() {
      host.music()?.frame({
        time: stage.time,
        beats: clock.beats,
        tempo: clock.bpm,
        light: phase === 'finale' || phase === 'end' ? 1 : model.light
      });
    },
    setPaused(paused) {
      if (paused) model.release();
    },
    again() {
      returnFrom = phase === 'end' || phase === 'finale' ? 1 : 0;
      returning = returnFrom ? RETURN_SECONDS : 0.4;
      laps += 1;
      // The clock kept time through the finale while the ground stood still. The
      // new lap starts from where the ground stopped, or the whole world would
      // jump to another angle; the song is re-aimed at that beat.
      clock.sync(model.beats);
      host.music()?.quiet();
      model = newRun();
      memory = createSongMemory(written);
      phase = 'waiting';
      stage.hero.motion.finished = false;
      shark.loop = 0;
      bar.setVisible(false);
      staff.setVisible(false);
      for (let index = 0; index < lights.length; index += 1) world.setLight(index, 0);
      world.answers.sleep();
    },
    autoplay(on) {
      pilot = on ? createAutopilot() : null;
      if (!on) model.release();
    },
    getState() {
      const next = nextHazard();
      return {
        phase,
        collected: model.collected,
        written: model.course.noteCount,
        light: model.light,
        lit: model.lit.size,
        inARow: model.inARow,
        bestInARow: model.bestInARow,
        hits: model.hits,
        lastHit,
        shield: model.shield,
        kept: memory.keptCount,
        beat: model.beats - model.course.start,
        nextHazard: next ? ((next.beat - model.beats) * 60) / Math.max(1, model.tempo) : null,
        autoplay: pilot !== null
      };
    },
    dispose() {
      staff.dispose();
      bar.dispose();
    }
  };
};
