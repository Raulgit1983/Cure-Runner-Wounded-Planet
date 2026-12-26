import {
  CHOMPER_PANELS,
  chomperInstruction,
  chomperStatus
} from '@/game/content/chomperText';
import { audioCueBus } from '@/game/services/audio/audioCueBus';
import { CHOMPER_RULES as R, type ChomperSnapshot } from '@/game/systems/boss/ChomperEncounter';
import type { ChapterMode, CourseNote, CourseView, ModeHost, ModeState } from '../../contracts';
import { mix, smoothstep } from '../../core/random';
import { midiOf, STEP_HEIGHT } from '../../game/notation';
import { button, focusQuietly, make } from '../../hud/dom';
import { planetText } from '../../content/planetText';
import { PLANET_RADIUS } from '../../content/worldConfig';
import { createNoteField, createStaffHud } from '../../notation';
import { createEffects } from '../../play/effects';
import { shadeAfterHit } from '../../run/afterHit';
import { createSongMemory } from '../../scores/songMemory';
import { heightOf, noteBeat, songBeat, songStart } from './arenaSpace';
import { createCueBot } from './bot';
import { COIL } from './bodyCurve';
import { isEarly, sinceCue } from './cue';
import { createArenaFigure } from './figure';
import { createFight } from './fight';
import { fetchGatheringFile, gatheringFile } from './gatheringFile';
import type { GatheringScene } from './gatheringScene';
import { createGlows } from './glow';
import { createHurry } from './hurry';
import { askToLeave } from './leaveQuestion';
import { createSongLights, type TuneHome } from './songLights';
import { createTouchGuard, listenToFingers } from './touchGuard';
import './encounter.css';

/**
 * The encounter: the 2D game's rules, untouched, seen from the side in 3D. The
 * ground stands still and the song follows the encounter's own clock.
 */
/** Chomper rises to his full height before the first warning. */
const SET_OFF_SECONDS = 1.3;
const HIT_SECONDS = 0.55;
/** The shared pose of a landing, held while a quick jump waits. */
const CROUCH = 0.08;
/** After the last energy the picture stays: he sees what happened before the panel comes. */
const LOST_SECONDS = 0.9;
/** The stumble is heard before the song stops. */
const HUSH_SECONDS = 0.35;
/** After the sixth note the song plays whole, at least this long; then the poster. */
const REST_SECONDS = 5.5;
/** The motif's lowest head hangs where the rule has its one note. */
const LOWEST_STEP = 7;
/** The song starts one empty cycle in, so its beats are never negative. */
const FIRST_BEAT = 8;
/** A note comes from Chomper to its place over the hero, and goes back if nobody wants it. */
const NOTE_FROM_BEATS = 1.35;
const NOTE_FROM_HEIGHT = 0.9;
const NOTE_COMES_SECONDS = 0.4;
const NOTE_GOES_SECONDS = 0.25;
/** The top of the hero's head, where a caught note meets him and stays while it sounds. */
const HEAD_TOP = 1.55;
/** Between his horns: there it goes in the last part of its value, never down to his face. */
const BROW = 1.1;
const GOES_IN_BEATS = 0.25;
/** A value this short lays no band on the ground: there the arrows of a warning have their place. */
const NO_BAND = 1.99;
/** The three that rise over the water at the end. */
const WORLDS = 3;
const STAYS: TuneHome = { x: 0, y: 0, goes: 0 };
/** The gathering is made in three parts while he only breathes, well before its music. */
const PREPARE_AT = [0.35, 0.65, 0.95] as const;
/**
 * Where the shark goes, added to his own flight: across, up. He never covers a
 * sign, the note or Chomper's face.
 */
const SHARK_PLACES = { free: [0, 0], entry: [-1.95, -0.9], ink: [-0.7, 1.65], note: [0.1, 1.8], aside: [0.85, 0.3], 'aside-wide': [-1.5, 0.2], rest: [-2.0, 0.1] } as const;

export const createEncounterMode = (host: ModeHost): ChapterMode => {
  const { stage, kit, chapter, layer, calm } = host;
  const { world, rig, shark, clock } = stage;
  const { written } = chapter.music;
  const motif = written.phrases.M;

  const figure = createArenaFigure(kit);
  const notes = createNoteField(kit);
  const effects = createEffects(world, kit.uniforms, kit.disposer);
  const songLights = createSongLights(kit);
  world.node.add(figure.node, notes.node, effects.node, songLights.node);

  // ------------------------------------------------------------- the gathering
  const glows = createGlows(kit, WORLDS);
  world.node.add(...glows.map(({ mesh }) => mesh));
  /**
   * Its file is asked for as he arrives, long before the last note. Without it the
   * song is heard to its end over the sleeping Chomper, and the poster comes as always.
   */
  let gathering: GatheringScene | null = null;
  let gone = false;
  const readyGathering = () => {
    const file = gatheringFile();
    if (file && !gone) gathering ??= file.createGatheringScene(stage, kit, calm, glows);
    return gathering !== null;
  };
  const askGathering = () => {
    if (!readyGathering()) void fetchGatheringFile().then(readyGathering);
  };
  askGathering();

  // ----------------------------------------------------------------- marks
  const bar = make('div', 'planet3d__bar');
  const status = make('div', 'planet3d__chip planet3d__energy');
  const pause = make('button', 'planet3d__pause');
  pause.type = 'button';
  pause.setAttribute('aria-label', planetText.pause);
  const bars = make('span', 'planet3d__bars');
  bars.setAttribute('aria-hidden', 'true');
  pause.append(bars);
  pause.addEventListener('click', () => host.pause());
  bar.append(status, pause);
  const instruction = make('p', 'planet3d__instruction');
  instruction.setAttribute('role', 'status');
  const lost = make('div', 'planet3d__veil');
  const lostPanel = make('div', 'planet3d__panel');
  // It comes by itself, under a thumb that was tapping to jump.
  const guard = createTouchGuard();
  const deafen = listenToFingers(guard);
  /** Beginning again harms nothing and answers to any new touch; the way out waits for a pause. */
  const guarded = (action: () => void, afterPause: boolean) => (event?: MouseEvent) => {
    if (guard.accepts(performance.now(), event?.detail === 0, afterPause)) action();
  };
  const retry = button(CHOMPER_PANELS.lost.action, guarded(() => comeBack(seen.notes), false));
  // The whole journey closes behind this one: it asks first, as on the poster.
  const ask = () => askToLeave(wayOut, () => host.leave());
  const wayOut = button(planetText.leave, guarded(ask, true), true);
  lostPanel.append(
    make('h2', 'planet3d__panel-title', CHOMPER_PANELS.lost.title),
    make('p', 'planet3d__panel-body', CHOMPER_PANELS.lost.body),
    retry,
    wayOut
  );
  lost.append(lostPanel);
  lost.hidden = true;
  /** The back gesture after a loss is the same door as the button, and asks the same. */
  const dialog = layer.closest('dialog');
  const back = (event: Event) => {
    if (over !== 'lost') return;
    event.preventDefault();
    if (!lost.hidden) ask();
  };
  dialog?.addEventListener('cancel', back);
  // The two bars Chomper gives back note by note, inked as they come.
  const staff = createStaffHud();
  const paper = make('div', 'planet3d__encounter-staff');
  paper.append(staff.node);
  layer.append(bar, instruction, paper, lost);

  let encounter = createFight();
  let seen: ChomperSnapshot = encounter.snapshot();
  let bot: ReturnType<typeof createCueBot> | null = null;
  let memory = createSongMemory(written);
  let begun = false;
  let settingOff = 0;
  let hitLock = 0;
  /** He answered the word at once: he bends his knees and jumps when it is good. */
  let waits = false;
  let hits = 0;
  let quietTime = 0;
  let restSeconds = REST_SECONDS;
  const hurry = createHurry();
  let over: 'no' | 'lost' | 'won' = 'no';
  /** Notes caught in this play, as the staff wants them. */
  const caught = new Set<number>();
  /** The caught note on its way down to the hero: it arrives as it sounds. */
  const meeting = { left: 0, total: 1, from: 0, fromHeight: 0 };
  let songFrom = 0;
  let songBeats = 0;
  let lastBar = -1;
  /** How far the ending has been shown, in beats of its song. A finger kept down makes it run ahead. */
  let shownBeat = 0;
  /** The gathering of this ending, if it was there when the last note came. */
  let staged: GatheringScene | null = null;

  /** The one note on offer, for the shared note field. */
  const offered: CourseNote = {
    id: 0, beat: 0, beats: 1, value: 'quarter', symbol: 'q', step: 0, midi: 60, height: heightOf(R.noteY),
    phrase: 0, index: 0, mark: 0, head: 0, quiet: false, state: 'waiting'
  };
  /** A caught note stays with him until this beat: as long as it sounds. */
  let ringsUntil = -1;
  const sounds = () => meeting.left > 0 || clock.beats < ringsUntil;
  const none: CourseNote[] = [];
  const some = [offered];
  let hangs = 0;
  /**
   * Beats between the note and the hero. The path moves, never the note's own beat:
   * the note field remembers where on the path each note stands.
   */
  let away = 0;
  const travelled = () => -away * course.beatAngle;
  /** The written note, with its true value; higher in the air is higher in pitch. */
  const offer = (index: number) => {
    if (offered.id === index + 1) return;
    const { beats, value, step, mark } = motif.notes[index];
    Object.assign(offered, {
      id: index + 1, index, mark, beats, value, step, state: 'waiting', symbol: motif.marks[mark].symbol,
      midi: midiOf(written, step)
    });
    hangs = heightOf(R.noteY) + (step - LOWEST_STEP) * STEP_HEIGHT;
  };
  /** Shows the bar that holds the note to come. */
  const writeStaff = (index: number) => {
    const note = motif.notes[Math.min(index, motif.notes.length - 1)];
    staff.show(written, motif, note.at < written.meter ? 0 : 1, caught);
  };
  const course: CourseView & { notes: readonly CourseNote[] } = {
    notes: none, rests: [], hazards: [], ledges: [], beatAngle: (Math.PI * 2) / written.beatsPerLap, start: 0, end: 0
  };

  /** The chip answers when a number changes: a small nod, and a warm edge when energy goes. */
  const nod = (lostOne: boolean) => {
    status.getAnimations?.().forEach((animation) => animation.cancel());
    const edge = lostOne ? '#ff9a6b' : '#ffd95e';
    const at = (size: number) => ({ borderColor: edge, transform: calm() ? 'none' : `scale(${size})` });
    status.animate?.([at(1), { ...at(1.07), offset: 0.15 }, { ...at(1), offset: 0.3 }, { ...at(1), offset: 0.7 }, {}], { duration: 1100, easing: 'ease-out' });
  };
  const write = () => {
    const text = chomperInstruction(sinceCue(seen) >= 0 ? 'attack' : seen.phase, seen.attack);
    if (instruction.textContent !== text) instruction.textContent = text;
    const energy = chomperStatus(seen.lives, R.lives, seen.notes, R.notesToWin);
    if (status.textContent !== energy) status.textContent = energy;
  };
  /** Before the first warning the song is already counting: he arrives on time. */
  const comeIn = () => {
    over = 'no';
    lost.hidden = true;
    begun = true;
    settingOff = SET_OFF_SECONDS;
    if (calm() && rig.entry > 0) {
      // Reduced motion: one picture gives way to the other, the camera does not travel.
      stage.dissolve?.(0.8);
      rig.entry = 0;
    }
    layer.dataset.bar = 'on';
    meeting.left = 0;
    songLights.clear();
    staged?.clear();
    staged = null;
    askGathering();
    writeStaff(seen.notes);
    staff.setVisible(true);
    clock.sync(FIRST_BEAT + songBeat({ phase: 'warning', phaseElapsed: -SET_OFF_SECONDS, cycle: 0 }));
    host.music()?.begin(FIRST_BEAT, memory);
    write();
  };
  /** `kept`: what Chomper has given back stays his. The energy is always whole again. */
  const comeBack = (kept: number) => {
    encounter = createFight(kept);
    if (kept === 0) {
      memory = createSongMemory(written);
      caught.clear();
    }
    const lit = (world.lights.length * kept) / R.notesToWin;
    hits = 0;
    hitLock = 0;
    waits = false;
    ringsUntil = -1;
    offered.id = 0;
    host.music()?.quiet();
    for (let index = 0; index < world.lights.length; index += 1) world.setLight(index, index < lit ? 1 : 0);
    stage.hero.motion.finished = false;
    rig.pullBack = 0;
    seen = encounter.snapshot();
    comeIn();
    host.refocus();
  };
  const again = () => comeBack(0);

  const compare = (before: ChomperSnapshot, now: ChomperSnapshot) => {
    const music = host.audible() ? host.music() : null;
    if (now.lives < before.lives) {
      hits += 1;
      hitLock = HIT_SECONDS;
      nod(true);
      effects.stumble(stage.hero.motion.height);
      music?.cue('stumble');
    }
    if (now.notes > before.notes) {
      const index = now.notes - 1;
      nod(false);
      const note = motif.notes[index];
      memory.caught(motif, index);
      // On the next beat, for exactly what it is worth.
      const beat = noteBeat(clock.beats);
      music?.note({ beat, beats: note.beats, midi: midiOf(written, note.step) }, now.notes);
      // The rule feels a note at one height, the pitch hangs it higher: it comes
      // down to his head and gets there when it is heard.
      offer(index);
      offered.state = 'collected';
      ringsUntil = beat + note.beats;
      meeting.total = meeting.left = Math.max(0.09, ((beat - clock.beats) * 60) / written.bpm);
      meeting.from = away;
      meeting.fromHeight = offered.height;
    }
    if (now.phase === 'warning' && before.phase === 'recovery') writeStaff(now.notes);
    if (now.phase === 'lost') {
      over = 'lost';
      quietTime = 0;
      write();
    } else if (now.phase === 'won') {
      over = 'won';
      write();
      quietTime = 0;
      hurry.reset();
      layer.dataset.bar = 'off';
      stage.hero.motion.finished = true;
      const from = songStart(clock.beats);
      const song = memory.ending();
      const last = song[song.length - 1];
      songFrom = from;
      songBeats = last.beat + last.beats;
      lastBar = -1;
      staged = gathering;
      songLights.write(song, staged?.homes(rig.camera) ?? (() => STAYS), rig.camera.aspect < 0.65);
      shownBeat = clock.beats - from;
      restSeconds = Math.max(REST_SECONDS, ((from + songBeats - clock.beats) * 60) / written.bpm);
      host.music()?.finale(from, song);
      host.reached('finale');
    }
  };
  const spot = rig.camera.position.clone();

  /** Hero and note have met: light, ink on the staff, a ring over the water. */
  const met = () => {
    const { notes: count } = seen;
    caught.add(count - 1);
    // Caught at the last moment it is heard when the next one is already asked for.
    writeStaff(seen.phase === 'warning' ? count : count - 1);
    effects.sparkle(notes.locate(offered, travelled(), spot), 0.7);
    for (let index = 0; index < (world.lights.length * count) / R.notesToWin; index += 1) world.setLight(index, 1);
    world.emitWave(0, 0, calm() ? 0.6 : 1.2);
  };
  /** Where the note on offer is at this moment. */
  const carryNote = (seconds: number) => {
    if (seen.phase === 'warning') offered.beats = Math.min(offered.beats, NO_BAND);
    if (meeting.left > 0) {
      meeting.left -= seconds;
      const share = Math.min(1, 1 - meeting.left / meeting.total);
      away = mix(meeting.from, 0, share);
      offered.height = mix(meeting.fromHeight, stage.hero.motion.height + HEAD_TOP, share * share);
      if (meeting.left <= 0) met();
    } else if (clock.beats < ringsUntil) {
      away = 0;
      offered.height = stage.hero.motion.height + mix(BROW, HEAD_TOP, smoothstep(0, GOES_IN_BEATS, ringsUntil - clock.beats));
    } else if (seen.phase === 'recovery') {
      offer(seen.notes);
      const { phaseElapsed: t } = seen;
      const here = calm() ? 1 : smoothstep(0, NOTE_COMES_SECONDS, t) * smoothstep(R.recoverySeconds, R.recoverySeconds - NOTE_GOES_SECONDS, t);
      away = NOTE_FROM_BEATS * (1 - here);
      offered.height = mix(NOTE_FROM_HEIGHT, hangs, here);
    }
  };

  const jump = () => {
    if (!encounter.jump()) return;
    const { jumpsUsed } = encounter.snapshot();
    if (host.audible()) audioCueBus.emit({ type: 'jump_player', intensity: jumpsUsed > 1 ? 1.4 : 1 });
    effects.dust(stage.hero.motion.height, 0.45);
  };

  const step = (seconds: number) => {
    const { hero } = stage;
    const { motion } = hero;
    if (settingOff > 0) {
      settingOff = Math.max(0, settingOff - seconds);
      rig.entry = Math.min(rig.entry, settingOff / SET_OFF_SECONDS);
      if (settingOff === 0) {
        encounter.start();
        seen = encounter.snapshot();
        write();
      }
    }
    if (over === 'no' && seen.phase !== 'ready') {
      if (bot?.(seen)) encounter.jump();
      if (waits && !isEarly(seen)) {
        waits = false;
        jump();
      }
      const before = seen;
      encounter.advance(seconds);
      seen = encounter.snapshot();
      compare(before, seen);
      if (over === 'no') {
        clock.sync(FIRST_BEAT + songBeat(seen));
        write();
      }
    }
    if (over === 'lost') {
      const before = quietTime;
      quietTime += seconds;
      if (before < HUSH_SECONDS && quietTime >= HUSH_SECONDS) host.music()?.quiet();
      if (lost.hidden && quietTime >= LOST_SECONDS) {
        layer.dataset.bar = 'off';
        lost.hidden = false;
        guard.show(performance.now());
        focusQuietly(retry);
      }
    }
    carryNote(seconds);
    hitLock = Math.max(0, hitLock - seconds);
    clock.setBpm(written.bpm);
    motion.height = Math.max(0, heightOf(seen.heroY));
    // The shared poses are tuned for a stronger jump; this keeps their order.
    motion.velocityY = seen.velocityY;
    motion.grounded = seen.grounded;
    motion.hitLockSeconds = hitLock;
    motion.landingLockSeconds = waits ? CROUCH : 0;
    motion.pace = 0;
    motion.floor = 0;
    motion.jumps = seen.jumpsUsed;
    motion.beats = clock.beats;
    motion.energy = seen.lives / R.lives;
    stage.cues.finale = over === 'won' ? quietTime : -1;
    stage.ground = { beats: 0, perSecond: 0 };
    if (over === 'won') {
      const before = quietTime;
      quietTime += hurry.step(seconds);
      motion.height = 0;
      motion.grounded = true;
      motion.velocityY = 0;
      for (const at of PREPARE_AT) if (before < at && quietTime >= at) staged?.prepare();
      shownBeat = clock.beats - songFrom + (hurry.ahead * written.bpm) / 60;
      if (before < restSeconds) staged?.step(shownBeat);
      // The poster is over: from here on the shore belongs to whoever leaves it.
      else staged?.clear();
      if (quietTime > 1.6) staff.setVisible(false);
      // Every bar of the song crosses the water from where he sleeps.
      const now = Math.floor((clock.beats - songFrom) / 4);
      if (now >= 0 && now !== lastBar && clock.beats - songFrom < songBeats) {
        lastBar = now;
        world.emitWave(COIL[0] / PLANET_RADIUS, COIL[2], calm() ? 0.35 : 0.8);
      }
      if (quietTime >= restSeconds && before < restSeconds) {
        host.reached('line');
        host.reached('card');
      }
    }
    if (!begun) {
      const { opening } = rig;
      world.spin = 0.9 * opening;
      world.setLight(world.heart, 0.6 * opening);
    }
    hero.shade += (shadeAfterHit(seen.invulnerability, calm()) - hero.shade) * (1 - Math.exp(-seconds * 16));
    const far = 1 + 1.25 * rig.opening;
    hero.scale = far;
    shark.scale = far * (rig.opening > 0 ? 1 : 0.8);
    // By the hero while the danger is low, higher when the ink passes over him
    // or a note needs the room.
    const near = !begun ? 0 : over === 'won' ? 0.75 : sounds() || seen.phase === 'recovery' ? 0.1 : seen.attack === 'high-burst' ? 0.28 : 0.62;
    const place = !begun || settingOff > 0
      ? (rig.entry > 0.4 && rig.opening < 0.2 ? 'entry' : 'free')
      // First he makes room for the note over the hero and for the world that rises
      // behind them; he comes down on the other side once that one is up.
      : over === 'won' ? (calm() ? shownBeat >= 0 : quietTime > 4.2) ? 'rest' : rig.camera.aspect > 1.2 ? 'aside-wide' : 'aside'
      // Out of the way before the jaws come back and the note comes out.
      : sounds() || seen.phase === 'recovery' || (seen.phase === 'attack' && seen.phaseProgress > 0.4) ? 'note' : seen.attack === 'high-burst' ? 'ink' : 'free';
    // Reduced motion: his new place comes with the next picture, not by flying there.
    const drift = calm() && (place === 'rest' || settingOff > 0) ? 1 : 1 - Math.exp(-seconds * 3.5);
    const { position } = shark.node;
    position.x += (SHARK_PLACES[place][0] - position.x) * drift;
    // He rises with every jump; over the note there is room for half of it only.
    const high = SHARK_PLACES[place][1] - (place === 'note' ? motion.height * 0.5 : 0);
    position.y += (high - position.y) * drift;
    shark.closeness += (near * (1 - rig.opening) - shark.closeness) * (1 - Math.exp(-seconds * 5));
  };

  const attack = (phase: string, kind: string) => () => seen.phase === phase && seen.attack === kind && seen.phaseProgress > 0.45;

  return {
    get canPause() {
      return over === 'no' && begun;
    },
    moments: {
      ready: () => seen.phase === 'ready',
      'warning-low': attack('warning', 'low-wave'),
      'attack-low': attack('attack', 'low-wave'),
      'warning-high': attack('warning', 'high-burst'),
      'attack-high': attack('attack', 'high-burst'),
      'warning-bite': attack('warning', 'bite-lunge'),
      'attack-bite': attack('attack', 'bite-lunge'),
      note: () => seen.phase === 'recovery' && seen.noteAvailable && seen.phaseElapsed > 0.3,
      hit: () => hitLock > 0.4,
      won: () => over === 'won',
      'gathering-beads': () => over === 'won' && shownBeat >= 13,
      'gathering-friends': () => over === 'won' && shownBeat >= 17,
      'gathering-back': () => over === 'won' && shownBeat >= 28,
      'gathering-turn': () => over === 'won' && shownBeat >= (staged?.turned ?? 0) + 2,
      lost: () => !lost.hidden,
      card: () => over === 'won' && quietTime >= restSeconds
    },
    begin() {
      if (begun) return;
      rig.entry = 1;
      comeIn();
    },
    press() {
      if (over === 'won') hurry.press(quietTime);
      if (over !== 'no') return;
      if (isEarly(seen)) waits = true;
      else jump();
    },
    release() {
      // The encounter's jump does not depend on how long it is held; the ending does.
      hurry.release();
    },
    step,
    place(seconds) {
      const { value: time } = kit.uniforms.uTime;
      figure.update(seen, { time, seconds, calm: calm(), entry: rig.entry * (1 - rig.away), heroHeight: stage.hero.motion.height, far: rig.opening, wide: rig.camera.aspect > 1.2, resting: over === 'won' ? quietTime : -1, laid: over === 'won' && calm() && shownBeat >= 0 });
      const show = sounds() || (seen.phase === 'recovery' && seen.noteAvailable && over === 'no');
      (course as { notes: readonly CourseNote[] }).notes = show ? some : none;
      notes.update(course, travelled(), time, kit.uniforms.uPulse.value, rig.camera, calm());
      songLights.update(shownBeat, rig.camera, calm());
      staged?.place(seconds);
      effects.density = stage.particles;
      effects.calm = calm();
      // The same bubble as in the worlds: back from a pause nothing can hit him yet.
      effects.shield = encounter.guarded && over === 'no' ? 1 : 0;
      effects.update(seconds, stage.hero.motion.height);
    },
    frame() {
      // He has stopped: no song goes on behind the panel.
      if (over === 'lost' && quietTime >= HUSH_SECONDS) return;
      host.music()?.frame({
        time: stage.time,
        beats: clock.beats,
        tempo: written.bpm,
        light: seen.notes / R.notesToWin
      });
    },
    setPaused(paused) {
      encounter.setPaused(paused);
    },
    again,
    autoplay(on) {
      bot = on ? createCueBot() : null;
    },
    getState(): ModeState {
      return {
        phase: over === 'no' ? seen.phase : over,
        collected: seen.notes,
        attack: seen.attack,
        lives: seen.lives,
        cycle: seen.cycle,
        hits,
        guarded: encounter.guarded,
        autoplay: bot !== null
      };
    },
    dispose() {
      gone = true;
      deafen();
      dialog?.removeEventListener('cancel', back);
      stage.hero.shade = 1;
      staff.dispose();
      shark.node.position.set(0, 0, 0);
      layer.replaceChildren();
      delete layer.dataset.bar;
    }
  };
};
