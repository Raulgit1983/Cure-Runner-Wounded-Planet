import { Vector3 } from 'three';
import { audioCueBus } from '@/game/services/audio/audioCueBus';
import type { ChapterMode, CourseHazard, Direction, ModeHost, ModeState, SongMemory } from '../contracts';
import { PLANET_RADIUS } from '../content/worldConfig';
import { clamp01, mix, smoothstep } from '../core/random';
import { createAutopilot, type Autopilot } from '../game/autopilot';
import { soundingOf } from '../game/notation';
import { createRunModel, type RunEvent, type RunModel } from '../game/runModel';
import { createRunBar } from '../hud/runBar';
import { createNoteField, createStaffHud } from '../notation';
import { createEffects } from '../play/effects';
import { createSongMemory } from '../scores/songMemory';
import { shadeAfterHit } from './afterHit';
import { cardIsDue, ENDING, hasteAfterTap, orbitOf, paceOfEnding, stretchOf, type Haste, type Stretch, type Taken } from './ending';
import { createLastStretch } from './lastStretch';
import { createLightRing } from './lightRing';
import { createOrbit } from './orbit';
import { createPages } from './page';

/**
 * The game on top of a world: feeds taps to the run model and turns what
 * happens there into light, movement, sound and marks on paper. No rules live
 * here, and no words: the flow around it owns the screens.
 */
export type RunPhase = 'waiting' | 'running' | 'finale' | 'end';

/** How much larger the hero is drawn from far away, as on a tiny planet. */
const FAR_SCALE = 1.25;
/** Beyond this angle from the hero a light is out of his sight, in radians. */
const IN_SIGHT = 0.75;
/** The opening: a slow turn with the brightest light in front, breathing. */
const OPENING_SPIN = { from: 0.06, perSecond: 0.045 };
const OPENING_NOTES = 10;
/** Way back down to the hero for another lap; and without the way, when there is none. */
const RETURN_SECONDS = 2.4;
const NO_WAY_SECONDS = 0.4;
/** Reduced motion: one picture melts into the next instead of travelling to it. */
const MELT_SECONDS = 0.8;
/**
 * Tiburoncín under something that hangs: how many beats before it reaches the hero
 * he goes down, and up again once it is past. He waits for him `beyond` it, where
 * no note stands: a long one hangs under each of them. Then how many beats ahead
 * of the hero he may be, his height over the ground, and how far behind the path.
 */
const DIVE = { from: 3.4, until: -0.25, pace: 4, beyond: 1.35, near: 1.6, far: 3.2, height: 1.05, back: -1 };
/**
 * A silence is written on the path too, pale as he is: from this many beats ahead
 * until it reaches the hero he keeps to the other side, this far to the right of
 * the hero as the lens sees it, and it comes in under a clear sky. A tall phone
 * has less room at that side and more above: there he also rises a little, and more
 * when he comes from guarding the hero. And he flies further off, by this share of his
 * distance to the lens: smaller, and behind the silence if they still meet.
 */
const HUSH = { from: 2.6, until: 0, pace: 4, right: -1.9, up: 0.35, onGuard: 0.95, off: 0.33 };
/** His loop of joy takes this many beats: it is not begun just before he goes down. */
const LOOP_BEATS = 2;
/** From the entry screen to the running camera, and to full speed. */
const SET_OFF_SECONDS = 1.3;
/** In reduced motion the camera waits here until the other two have gone, and then cuts. */
const FRIENDS_LEAVE = 0.9;
const HINT_SECONDS = 9;
/** The bar and the staff leave once the last note has been read: the found object is what matters. */
const SCREENS_OFF = 0.5;
/** The found object: where it waits, where he holds it, and where it rests. */
const FOUND = {
  waits: 1.9,
  seen: 9,
  held: { x: 0.12, y: 2.15, z: 0.3 },
  rest: { x: 0.95, y: 1.75, z: 0.35 },
  half: 0.8
};
/** Of a hero, with room for the tallest horns and for his arms. */
const HORNS = 1.95;
const BROAD = 0.85;
/** Tiburoncín flies this close to him on the last stretch. */
const SIDE_BY_SIDE = 0.8;
/**
 * And this far to the side, as the lens sees it, so that no note and no treasure
 * covers him. Once they have met there are no more notes ahead, and on a tall
 * phone he crosses to that side, where there is room.
 */
const ASIDE = { tall: { right: 0.3, up: 0.75 }, met: { right: 3.05, up: 0.2 }, wide: { right: -1.7, up: 0.1 } };
/** Air between what is written at the top and him, in pixels. */
const UNDER_WORDS = 5;
/**
 * The ground curves away ahead, and it takes some of the climb out of a rising
 * tune. The picture leans against it on a tall phone: 5 of the 8 degrees tried,
 * enough to see the notes climb while the hero still stands straight.
 */
const LEAN = (5 * Math.PI) / 180;

export const createRunMode = (host: ModeHost): ChapterMode => {
  const { stage, kit, chapter, layer, calm } = host;
  const { world, shark, rig, clock } = stage;
  const { uniforms } = kit;
  const { written } = chapter.music;
  const { lights, heart } = world;
  if (!chapter.run) throw new Error('This chapter has no run.');

  const notes = createNoteField(kit, { running: true });
  const hazards = chapter.run.createHazards(kit, world);
  const found = chapter.run.createFound(kit);
  const effects = createEffects(world, uniforms, kit.disposer);
  const lastStretch = createLastStretch(kit, world);
  const ring = createLightRing(kit);
  const staff = createStaffHud();
  const bar = createRunBar(layer, () => host.pause(), staff.node);
  bar.setVisible(false);
  bar.setHint(false);
  rig.lean = LEAN;
  notes.spiralCount = OPENING_NOTES;

  let laps = 0;
  const newRun = () => createRunModel({ lights, score: written, startBeats: clock.beats });
  let model: RunModel = newRun();
  const orbit = createOrbit(kit, model.course.noteCount);
  world.node.add(notes.node, effects.node, found.node, lastStretch.node, ring.node, orbit.node);
  let memory = createSongMemory(written);
  let phase: RunPhase = 'waiting';
  let pilot: Autopilot | null = null;
  /** Seconds since he met the object. */
  let finaleTime = 0;
  let stretch: Stretch = stretchOf(model.course);
  /** Every head he touched, in playing order: they come back at the end. */
  const taken: Taken[] = [];
  /** Ground under him in beats: after the meeting it no longer follows the song. */
  let ground = clock.beats;
  /** The same object in every step: the runtime reads it between two of them. */
  const drive = { beats: 0, perSecond: 0 };
  /** What he shows of a jump that the breath has slowed down. */
  let floating = 0;
  /** He took it from the ground: he goes up to meet it. */
  let lifted = false;
  /** How bright every light was when the world held its breath. */
  let turnedOn = 0;
  let sung = false;
  let haste: Haste = 'none';
  /** Seconds since the last touch. */
  let rested = 0;
  let returning = 0;
  /** 1 after a finale, 0 from the pause panel: the camera never left. */
  let returnFrom = 1;
  let settingOff = 0;
  let hintTime = 0;
  let cheer = 0;
  let speed = 0;
  let nudge = 0;
  let aside = 0;
  let crossed = 0;
  let hopped = 0;
  /** Last thing that hit him or was sent away, for the debug moments. */
  let lastHit: CourseHazard['form'] | 'shielded' | null = null;
  let phraseIndex = -1;
  /** 0..1: how far Tiburoncín has gone down to show the way. */
  let dive = 0;
  /** The place he goes down to, in beats of the song. */
  let below = 0;
  /** 0..1: how far he has made room for a rest that is coming. */
  let hush = 0;
  /** He has a way to show: whatever there is to celebrate waits until then. */
  let busy = false;
  /** What is on the paper: the bar being run, the next one, or what the world answers. */
  let pages = createPages(model.course, memory);
  /** Touched already, but not heard yet: it turns gold on the paper when it sounds. */
  const toSound: Array<{ phrase: number; index: number; beat: number }> = [];
  const at = new Vector3();
  const lensRight = new Vector3();
  const chest = () => at.set(0, PLANET_RADIUS + stage.hero.motion.height + 0.85, 0.1);

  /** What is written up there, for the shark, who flies below it. It depends on the shape of the screen. */
  let shape = 0;
  const overhead = { bar: 1, paper: 1, left: -1, right: 1 };
  const measure = () => {
    shape = rig.camera.aspect;
    const { offsetWidth: width, offsetHeight: height } = layer;
    const { node: paper } = staff;
    const ends = (bottom: number) => 1 - (2 * (bottom + UNDER_WORDS)) / height;
    const strip = layer.querySelector<HTMLElement>('.planet3d__bar');
    overhead.bar = strip ? ends(strip.offsetTop + strip.offsetHeight) : 1;
    // Where the paper is not shown at all, it has no height.
    overhead.paper = paper.offsetHeight ? ends(paper.offsetTop + paper.offsetHeight) : overhead.bar;
    overhead.left = ((paper.offsetLeft - paper.offsetWidth / 2) / width) * 2 - 1;
    overhead.right = overhead.left + (paper.offsetWidth / width) * 2;
  };

  /** Whoever is up there matters more than the paper: it turns to glass while he passes behind it. */
  let glass = false;
  const reaches = (height: number) => {
    const { camera } = rig;
    at.set(0, height, 0);
    const half = (BROAD * camera.projectionMatrix.elements[0]) / at.distanceTo(camera.position);
    const { x, y } = at.project(camera);
    return y > overhead.paper && x + half > overhead.left && x - half < overhead.right;
  };
  const clearPaper = () => {
    const { motion, scale } = stage.hero;
    const wanted =
      staff.node.dataset.shown === 'on' &&
      (reaches(PLANET_RADIUS + motion.height + HORNS * scale) ||
        (phase === 'finale' && reaches(found.node.position.y + FOUND.half * scale)));
    if (wanted === glass) return;
    glass = wanted;
    staff.node.dataset.glass = glass ? 'on' : 'off';
  };

  const paint = () => {
    staff.setVisible(pages.phrase !== null);
    if (pages.phrase) staff.show(written, pages.phrase, pages.bar, pages.gold, pages.sounding);
  };
  /** Whatever has begun to sound since the last step turns gold. */
  const inkHeard = () => {
    let heard = false;
    while (toSound.length && toSound[0].beat <= model.beats) {
      const { phrase, index } = toSound[0];
      toSound.shift();
      if (pages.ink(phrase, index, model.beats)) heard = true;
    }
    if (heard) paint();
  };

  /** Height of the little hops of joy, on the beat: two, then a rest. */
  const hop = (still: boolean) => {
    const beat = Math.max(0, clock.beats - stretch.theme);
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
        if (phrase) {
          memory.caught(phrase, note.index);
          taken.push({ phrase, pass: note.phrase, index: note.index, beat: note.beat });
        }
        const sound = soundingOf(note, event.touch);
        music?.note({ ...sound, midi: note.midi }, event.inARow);
        toSound.push({ phrase: note.phrase, index: note.index, beat: sound.beat });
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
        break;
      case 'passed':
        if (event.phrase.written) memory.passed(event.phrase.written);
        break;
      case 'movement':
        world.emitWave(world.travel, 0, 1.3);
        cheer = 1.1;
        break;
      case 'complete':
        // One bar with the heart alone, and the song comes back whole.
        sung = true;
        host.music()?.finale(stretch.theme, memory.ending());
        orbit.fill(orbitOf(taken, written, memory.ending()), (beat) => (beat - ground) * model.course.beatAngle);
        break;
      case 'finale':
      case 'cleared':
        break;
    }
  };

  /** Hero and object meet on the last note. From here on nothing can go wrong. */
  const meet = () => {
    phase = 'finale';
    finaleTime = 0;
    haste = 'none';
    sung = false;
    hopped = 0;
    turnedOn = 0;
    ground = model.beats;
    floating = model.jumper.height;
    lifted = floating < ENDING.lift && !calm();
    cheer = 1.6;
    bar.setHint(false);
    // Nobody jumps any more; his feet still come down by themselves.
    model.release();
    for (let index = 0; index < lights.length; index += 1) {
      if (model.lit.has(index)) world.setLight(index, ENDING.breathLight);
    }
    if (host.audible()) host.music()?.cue('found');
    effects.burst(chest());
    host.reached('finale');
  };

  /** The ring that leaves his feet wakes every light it passes over. */
  const spread = () => {
    const { from, to } = ENDING.ring;
    if (finaleTime < from || turnedOn >= Math.PI) return;
    if (turnedOn === 0) world.emitWave(world.travel, 0, 2);
    // It leaves slowly, while he is near; the far side it takes at a run.
    turnedOn = Math.min(Math.PI, 0.05 + clamp01((finaleTime - from) / (to - from)) ** 1.5 * Math.PI);
    const reach = Math.cos(turnedOn);
    const x = Math.sin(world.travel);
    const y = Math.cos(world.travel);
    for (let index = 0; index < lights.length; index += 1) {
      if (turnedOn >= Math.PI || lights[index][0] * x + lights[index][1] * y >= reach) world.setLight(index, 1);
    }
  };

  const startRunning = () => {
    phase = 'running';
    world.spin = 0;
    if (!model.lit.has(heart)) world.setLight(heart, 0);
    hintTime = 0;
    model.begin();
    taken.length = 0;
    orbit.clear();
    stretch = stretchOf(model.course);
    lastStretch.lay(stretch, model.course.beatAngle);
    pages = createPages(model.course, memory);
    // The paper and the music sing the same answer, whoever comes to it first.
    const shared: SongMemory = Object.create(memory, { takeAnswer: { value: () => pages.nextAnswer(phraseIndex) } });
    host.music()?.begin(model.course.start, shared);
    bar.setLight(0);
    bar.setInARow(0);
    bar.setVisible(true);
    bar.setHint(laps === 0);
    phraseIndex = -1;
    toSound.length = 0;
    // The first bar is already on paper while the heart counts in.
    paint();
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
    const { wave, climb } = ENDING;
    const glory = uniforms.uGlory.value;
    const t = clamp01((finaleTime - wave.from) / (wave.to - wave.from));
    glory.x = (t * 0.7 + smoothstep(0, 1, t) * 0.3) * (Math.PI + 0.6);
    glory.y = smoothstep(wave.from, wave.from + 0.5, finaleTime);
    glory.w = Math.sin(Math.PI * Math.min(1, t * 1.04)) ** 0.6 * (still ? 0.4 : 1);
    const climbing = finaleTime - climb.from;
    glory.z = climbing < 0 ? -1 : -0.3 + ((climbing % climb.every) / climb.every) * 2.4;
    if (t > 0.1) world.answers.wakeAll();
  };

  /**
   * It waits over the last note. If he jumps he takes it in the air; if he does
   * not, it comes down to him. Then it rests at his side.
   */
  const showFound = (seconds: number, still: boolean) => {
    const ahead = stretch.meet - model.beats;
    const near = phase === 'finale' || phase === 'end' || (phase === 'running' && ahead < FOUND.seen);
    found.shown += ((near ? 1 : 0) - found.shown) * (1 - Math.exp(-seconds * (near ? 4 : 8)));
    const met = phase === 'finale' ? smoothstep(0, 0.15, finaleTime) * (1 - smoothstep(0.6, 2, finaleTime)) : 0;
    found.glow = Math.max(met, 0.5 + 0.5 * (still ? 0.3 : clock.pulse));
  };
  const placeFound = () => {
    const { scale, motion } = stage.hero;
    const { position } = found.node;
    if (phase === 'running') {
      const angle = (stretch.meet - motion.beats) * model.course.beatAngle;
      const reach = PLANET_RADIUS + FOUND.waits;
      position.set(Math.sin(angle) * reach, Math.cos(angle) * reach, 0);
    } else {
      const taking = smoothstep(0, 0.28, finaleTime);
      const resting = smoothstep(1, 1.9, finaleTime);
      const { held, rest } = FOUND;
      const y = mix(FOUND.waits, mix(held.y + motion.height, rest.y, resting), taking);
      position.set(
        mix(0, mix(held.x, rest.x, resting), taking) * scale,
        PLANET_RADIUS + (y + (1 - found.shown) * 1.4) * scale,
        mix(0, mix(held.z, rest.z, resting), taking) * scale
      );
    }
    found.node.scale.setScalar(Math.max(0.001, found.shown * scale));
  };

  /** The breath: everything slows down, the ground stops, he comes down softly. */
  const settle = (seconds: number) => {
    const { breath, breathPace, still } = ENDING;
    const slow = 1 - (1 - breathPace) * smoothstep(0, 0.12, finaleTime);
    const rate = finaleTime < breath * 0.75 ? slow : breathPace * (1 - smoothstep(breath * 0.75, still, finaleTime));
    ground += (seconds * rate * written.bpm) / 60;
    const down = model.jumper.height;
    if (lifted && finaleTime < breath) floating += (ENDING.lift - floating) * (1 - Math.exp(-seconds * 7));
    else if (floating > down) floating += (down - floating) * (1 - Math.exp(-seconds * (finaleTime < breath ? 1.2 : 11)));
    else floating = down;
    return (rate * written.bpm) / 60;
  };

  /** The camera goes out in two steps, or cuts over a cross-fade. */
  const leave = (before: number, still: boolean) => {
    const { halfWay, allOut, loop, cut } = ENDING;
    if (still) {
      if (before < cut && finaleTime >= cut) {
        stage.dissolve?.(0.9);
        rig.pullBack = 1;
      }
      rig.approach = finaleTime < cut ? 1 : 0;
      shark.loop = 0;
      return;
    }
    rig.approach = 1 - smoothstep(halfWay.from, halfWay.to, finaleTime);
    rig.pullBack =
      halfWay.at * smoothstep(halfWay.from, halfWay.to, finaleTime) +
      (1 - halfWay.at) * smoothstep(allOut.from, allOut.to, finaleTime);
    shark.loop = clamp01((finaleTime - loop.from) / (loop.to - loop.from));
  };

  const step = (seconds: number) => {
    const { hero } = stage;
    const still = calm();
    rested += seconds;
    if (returning > 0) {
      returning = Math.max(0, returning - seconds);
      rig.pullBack = (returnFrom * returning) / RETURN_SECONDS;
      if (returning === 0) startRunning();
    }
    if (settingOff > 0) {
      settingOff = Math.max(0, settingOff - seconds);
      if (!still) rig.entry = settingOff / SET_OFF_SECONDS;
      else if (settingOff === 0) {
        stage.dissolve?.(MELT_SECONDS);
        rig.entry = 0;
      }
    }

    // Nobody moves on the entry screen: the world waits for the button.
    if (phase !== 'waiting') {
      pilot?.steer(model);
      for (const event of model.step(seconds)) react(event);
      if (toSound.length) inkHeard();
      if (phase === 'running' && model.beats >= stretch.meet) meet();
    }

    const { motion } = hero;
    const { jumper } = model;
    const ended = phase === 'finale' || phase === 'end';
    const rolling = ended ? settle(seconds) : phase === 'waiting' ? 0 : model.tempo / 60;
    if (!ended) ground = model.beats;
    const landed = ended && finaleTime > ENDING.breath && floating < 0.03;
    motion.height = ended ? (landed ? hop(still) : floating) : jumper.height;
    motion.floor = ended ? 0 : jumper.floor;
    motion.jumps = ended ? 0 : jumper.jumpsUsed;
    motion.velocityY = !ended ? jumper.velocityY : landed || motion.height < 0.01 ? 0 : finaleTime < ENDING.breath ? -180 : 380;
    motion.grounded = ended ? motion.height < 0.01 : jumper.grounded;
    motion.hitLockSeconds = model.hitLock;
    motion.landingLockSeconds = ended ? 0 : model.landingLock;
    motion.finished = ended && finaleTime > ENDING.breath;
    motion.beats = ground;
    motion.pace = (rolling * 60) / written.bpm;
    drive.beats = ground;
    drive.perSecond = rolling;
    stage.ground = drive;

    const { cues } = stage;
    cues.finale = ended ? finaleTime : -1;
    cues.inARow = model.inARow;
    cues.hazardIn = phase === 'running' ? (nextHazard()?.beat ?? Infinity) - model.beats : Infinity;

    const arriving = phase === 'running' ? smoothstep(stretch.lights, stretch.meet - 8, model.beats) : 0;
    if (ended) {
      const before = finaleTime;
      finaleTime += seconds * (phase === 'finale' ? paceOfEnding(haste, finaleTime) : 1);
      // The song goes on over a world that has come to rest.
      clock.setBpm(written.bpm);
      leave(before, still);
      spread();
      shine(still);
      if (before <= SCREENS_OFF && finaleTime > SCREENS_OFF) {
        bar.setVisible(false);
        staff.setVisible(false);
      }
      // A puff every time he touches the ground, while he is close enough.
      if (hopped > 0.02 && motion.height <= 0.02 && rig.pullBack < 0.6 && !still) effects.dust(0, 0.4);
      hopped = motion.height;
      if (finaleTime >= ENDING.line && before < ENDING.line) host.reached('line');
      if (phase === 'finale' && sung && cardIsDue(haste, finaleTime, clock.beats >= stretch.over)) {
        phase = 'end';
        host.reached('card');
      }
    } else if (phase === 'running') {
      clock.setBpm(model.tempo);
      clock.sync(model.beats);
      rig.approach = arriving;
    }

    if (phase === 'running' && pages.step(model.beats)) paint();
    if (hintTime < HINT_SECONDS && phase === 'running') {
      hintTime += seconds;
      if (hintTime >= HINT_SECONDS) bar.setHint(false);
    }
    if (!busy) cheer = Math.max(0, cheer - seconds);
    nudge *= Math.exp(-seconds * 9);
    const pace = phase === 'running' ? 0.25 + model.movement * 0.3 : 0;
    speed += (pace - speed) * (1 - Math.exp(-seconds * 1.2));
    rig.speed = speed;
    rig.nudge = still ? 0 : nudge;
    shark.cheer += ((cheer > 0 && !busy ? 0.75 : 0) - shark.cheer) * (1 - Math.exp(-seconds * 5));
    const guarding = model.shield && phase === 'running';
    // He keeps his place while they look at what they found.
    const near = phase === 'finale' && finaleTime < ENDING.halfWay.from ? 1 : arriving;
    const beside = Math.max(guarding ? 1 : 0, near * SIDE_BY_SIDE);
    shark.closeness += (beside - shark.closeness) * (1 - Math.exp(-seconds * 3.4));
    // First he shows the way under what still hangs, and then he makes room.
    const wantsAside = guarding ? 0 : near * (1 - dive);
    aside += (wantsAside - aside) * (1 - Math.exp(-seconds * 3.4));
    if (phase === 'running' && shape !== rig.camera.aspect) measure();
    const { roof } = shark;
    const settles = 1 - Math.exp(-seconds * 4);
    roof.left = overhead.left;
    // At the end he waits until they have faded.
    const read = phase === 'running' || (phase === 'finale' && finaleTime < SCREENS_OFF + 0.3);
    roof.bar += ((read ? overhead.bar : 1) - roof.bar) * settles;
    roof.paper += ((read ? (pages.phrase ? overhead.paper : overhead.bar) : 1) - roof.paper) * settles;
    if (aside < 0.02 && wantsAside === 0) aside = crossed = 0;
    // A phone held sideways has room for him; a tall one would cut him off.
    const { tall, met, wide } = ASIDE;
    const isWide = rig.camera.aspect > 1.2;
    crossed += ((phase === 'finale' && !isWide ? 1 : 0) - crossed) * (1 - Math.exp(-seconds * 4.5));
    const toRight = isWide ? wide.right : mix(tall.right, met.right, crossed);
    const toTop = isWide ? wide.up : mix(tall.up, met.up, crossed);
    lensRight.setFromMatrixColumn(rig.camera.matrixWorld, 0);
    shark.node.position.set(0, toTop * aside, 0).addScaledVector(lensRight, toRight * aside);
    makeRoom(seconds);
    showTheWay(seconds);
    // Back from a pause the same bubble says that nothing can hit him yet.
    effects.shield = guarding || (model.grace > 0 && phase === 'running') ? 1 : 0;
    hero.shade += (shadeAfterHit(model.invulnerable, still) - hero.shade) * (1 - Math.exp(-seconds * 16));
    showFound(seconds, still);

    notes.spiral = 0;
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
    const ended = phase === 'finale' || phase === 'end';
    const retreat = phase === 'finale' ? clamp01(0.02 + finaleTime / 0.7) : ended ? 1 : 0;
    hazards.update(model.course, seconds, retreat, ground, still);
    lastStretch.update(
      phase === 'waiting' ? -Infinity : stage.hero.motion.beats,
      world.travel, seconds, ended ? smoothstep(0.1, 0.8, finaleTime) : 0, rig.camera, still, model.course.hazards
    );
    ring.update(ended ? turnedOn : 0, still);
    if (orbit.ready) orbit.update(finaleTime, clock.beats - stretch.theme, rig.camera, still);
    placeFound();
    clearPaper();
    found.update(uniforms.uTime.value, seconds, rig.camera, still);
    effects.update(seconds, stage.hero.motion.height);
  };

  /**
   * Under whatever hangs, Tiburoncín goes first: he dives and waits just behind it,
   * low, until the hero is through. The way is below, and nothing has to say so.
   */
  const showTheWay = (seconds: number) => {
    let low = 0;
    busy = false;
    if (phase === 'running' && !model.shield) {
      for (const { form, beat } of model.course.hazards) {
        const ahead = beat - model.beats;
        if (form !== 'high' || ahead < DIVE.until || ahead > DIVE.from + LOOP_BEATS) continue;
        busy = true;
        if (ahead > DIVE.from) continue;
        low = 1;
        below = beat + DIVE.beyond;
      }
    }
    dive += (low - dive) * (1 - Math.exp(-seconds * DIVE.pace));
    if (low === 0 && dive < 0.004) dive = 0;
    if (dive === 0) return;
    const angle = Math.min(DIVE.far, Math.max(DIVE.near, below - model.beats)) * model.course.beatAngle;
    const radius = PLANET_RADIUS + DIVE.height;
    // From wherever he is by now, so that he never jumps from one place to another.
    at.set(Math.sin(angle) * radius, Math.cos(angle) * radius, DIVE.back).sub(shark.position);
    shark.node.position.lerp(at, smoothstep(0, 1, dive));
  };

  const makeRoom = (seconds: number) => {
    const coming =
      phase === 'running' &&
      model.course.rests.some(({ beat }) => beat - model.beats < HUSH.from && beat - model.beats > HUSH.until);
    hush += ((coming ? 1 : 0) - hush) * (1 - Math.exp(-seconds * HUSH.pace));
    if (!coming && hush < 0.004) hush = 0;
    if (hush === 0) return;
    const { node, position } = shark;
    const right = at.copy(position).add(node.position).setY(position.y + node.position.y - PLANET_RADIUS).dot(lensRight);
    const lack = Math.min(0, HUSH.right - right);
    const given = smoothstep(0, 1, hush);
    node.position.addScaledVector(lensRight, lack * given);
    if (rig.camera.aspect < 1) node.position.y += mix(HUSH.up, HUSH.onGuard, shark.closeness) * given;
    at.copy(position).add(node.position).sub(rig.camera.position);
    node.position.addScaledVector(at, HUSH.off * given);
  };

  const nextHazard = () => {
    for (const hazard of model.course.hazards) if (hazard.beat > model.beats && hazard.state === 'waiting') return hazard;
    return undefined;
  };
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
      'jump-apex': () => !model.jumper.grounded && model.jumper.height > 0.9 && Math.abs(model.jumper.velocityY) < 60,
      low: () => facing('low'),
      high: () => facing('high'),
      ledge: () => model.course.ledges.some((ledge) => ledge.state === 'mounted' && model.beats > ledge.from + 1),
      hit: () => model.hitLock > 0.4,
      bubble: () => model.shield && shark.closeness > 0.9,
      'last-stretch': () => phase === 'running' && stretch.meet - model.beats < 7,
      'last-bar': () => phase === 'running' && stretch.meet - model.beats < 1.5,
      found: () => phase === 'finale' && finaleTime > 0.4,
      finale: () => phase === 'finale' && finaleTime > ENDING.wave.to - 1,
      card: () => phase === 'end'
    },
    begin() {
      if (phase !== 'waiting') return;
      rig.entry = 1;
      settingOff = calm() ? FRIENDS_LEAVE : SET_OFF_SECONDS;
      startRunning();
    },
    press() {
      if (phase === 'finale') haste = hasteAfterTap(haste, finaleTime, rested);
      else if (phase === 'running') model.press();
      rested = 0;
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
        light: phase === 'finale' || phase === 'end' ? Math.max(model.light, smoothstep(ENDING.ring.from, ENDING.ring.to, finaleTime)) : model.light
      });
    },
    setPaused(paused) {
      if (paused) model.release();
      else model.welcomeBack();
    },
    again() {
      const fromAfar = phase === 'end' || phase === 'finale';
      if (fromAfar && calm()) stage.dissolve?.(MELT_SECONDS);
      returnFrom = fromAfar && !calm() ? 1 : 0;
      returning = returnFrom ? RETURN_SECONDS : NO_WAY_SECONDS;
      laps += 1;
      // The clock kept time through the finale while the ground stood still. The
      // new lap starts from where the ground stopped, or the whole world would
      // jump to another angle; the song is re-aimed at that beat.
      clock.sync(ground);
      host.music()?.quiet();
      model = newRun();
      memory = createSongMemory(written);
      taken.length = 0;
      orbit.clear();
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
        grace: model.grace,
        kept: memory.keptCount,
        beat: model.beats - model.course.start,
        toMeet: stretch.meet - model.beats,
        nextHazard: next ? ((next.beat - model.beats) * 60) / Math.max(1, model.tempo) : null,
        autoplay: pilot !== null
      };
    },
    dispose() {
      stage.hero.shade = 1;
      shark.node.position.set(0, 0, 0);
      Object.assign(shark.roof, { bar: 1, paper: 1, left: -1 });
      staff.dispose();
      bar.dispose();
    }
  };
};
