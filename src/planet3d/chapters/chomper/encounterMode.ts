import {
  CHOMPER_PANELS,
  chomperInstruction,
  chomperStatus
} from '@/game/content/chomperText';
import { audioCueBus } from '@/game/services/audio/audioCueBus';
import { CHOMPER_RULES as R, ChomperEncounter, type ChomperSnapshot } from '@/game/systems/boss/ChomperEncounter';
import type { ChapterMode, CourseNote, CourseView, ModeHost, ModeState } from '../../contracts';
import { smoothstep } from '../../core/random';
import { midiOf, STEP_HEIGHT } from '../../game/notation';
import { button, make } from '../../hud/dom';
import { planetText } from '../../content/planetText';
import { createNoteField } from '../../notation';
import { createEffects } from '../../play/effects';
import { createSongMemory } from '../../scores/songMemory';
import { heightOf, songBeat } from './arenaSpace';
import { createCueBot } from './bot';
import { createArenaFigure } from './figure';
import './encounter.css';

/**
 * The encounter: the 2D game's rules, untouched, seen from the side in 3D. The
 * ground stands still and the song follows the encounter's own clock.
 * Placeholder drawing by the integrator; the rules and the seams are final.
 */
/** Chomper rises to his full height before the first warning. */
const SET_OFF_SECONDS = 1.3;
const HIT_SECONDS = 0.55;
/** After the sixth note the song plays whole, at least this long; then the poster. */
const REST_SECONDS = 5.5;
/** One tap brings the poster sooner, once the light has begun to spread. */
const HURRY_AFTER = 2;
const HURRY = 5;
/** The motif's lowest head hangs where the rule has its one note. */
const LOWEST_STEP = 7;
/** The song starts one empty cycle in, so its beats are never negative. */
const FIRST_BEAT = 8;

export const createEncounterMode = (host: ModeHost): ChapterMode => {
  const { stage, kit, chapter, layer, calm } = host;
  const { world, rig, shark, clock } = stage;
  const { written } = chapter.music;
  const motif = written.phrases.M;

  const figure = createArenaFigure(kit);
  const notes = createNoteField(kit);
  const effects = createEffects(world, kit.uniforms, kit.disposer);
  world.node.add(figure.node, notes.node, effects.node);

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
  const retry = button(CHOMPER_PANELS.lost.action, () => restart());
  lostPanel.append(
    make('h2', 'planet3d__panel-title', CHOMPER_PANELS.lost.title),
    make('p', 'planet3d__panel-body', CHOMPER_PANELS.lost.body),
    retry,
    button(planetText.leave, () => host.leave(), true)
  );
  lost.append(lostPanel);
  lost.hidden = true;
  layer.append(bar, instruction, lost);

  let encounter = new ChomperEncounter();
  let seen: ChomperSnapshot = encounter.snapshot();
  let bot: ReturnType<typeof createCueBot> | null = null;
  let memory = createSongMemory(written);
  let begun = false;
  let settingOff = 0;
  let hitLock = 0;
  let hits = 0;
  let quietTime = 0;
  let restSeconds = REST_SECONDS;
  let hurried = false;
  let over: 'no' | 'lost' | 'won' = 'no';

  /** The one note on offer, for the shared note field. */
  const offered: CourseNote = {
    id: 0, beat: 0, beats: 1, value: 'quarter', symbol: 'q', step: 0, midi: 60, height: heightOf(R.noteY),
    phrase: 0, index: 0, mark: 0, head: 0, quiet: false, state: 'waiting'
  };
  const none: CourseNote[] = [];
  const some = [offered];
  /** The written note, with its true value; higher in the air is higher in pitch. */
  const offer = (index: number) => {
    if (offered.id === index + 1) return;
    const { beats, value, step, mark } = motif.notes[index];
    Object.assign(offered, {
      id: index + 1, index, mark, beats, value, step, symbol: motif.marks[mark].symbol,
      midi: midiOf(written, step), height: heightOf(R.noteY) + (step - LOWEST_STEP) * STEP_HEIGHT
    });
  };
  const course: CourseView & { notes: readonly CourseNote[] } = {
    notes: none, rests: [], hazards: [], ledges: [], beatAngle: (Math.PI * 2) / written.beatsPerLap, start: 0, end: 0
  };

  const write = () => {
    const text = chomperInstruction(seen.phase, seen.attack);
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
    layer.dataset.bar = 'on';
    clock.sync(FIRST_BEAT + songBeat({ phase: 'warning', phaseElapsed: -SET_OFF_SECONDS, cycle: 0 }));
    host.music()?.begin(FIRST_BEAT, memory);
    write();
  };
  const restart = () => {
    encounter = new ChomperEncounter();
    memory = createSongMemory(written);
    hitLock = 0;
    host.music()?.quiet();
    for (let index = 0; index < world.lights.length; index += 1) world.setLight(index, 0);
    stage.hero.motion.finished = false;
    rig.pullBack = 0;
    seen = encounter.snapshot();
    comeIn();
    host.refocus();
  };

  const compare = (before: ChomperSnapshot, now: ChomperSnapshot) => {
    const music = host.audible() ? host.music() : null;
    if (now.lives < before.lives) {
      hits += 1;
      hitLock = HIT_SECONDS;
      effects.stumble(stage.hero.motion.height);
      music?.cue('stumble');
    }
    if (now.notes > before.notes) {
      const note = motif.notes[now.notes - 1];
      memory.caught(motif, now.notes - 1);
      // On the next quarter of a beat, for exactly what it is worth.
      music?.note({ beat: Math.ceil(clock.beats * 4) / 4, beats: note.beats, midi: midiOf(written, note.step) }, now.notes);
      effects.sparkle(notes.locate(offered, 0, spot), 0.7);
      const share = now.notes / R.notesToWin;
      for (let index = 0; index < world.lights.length * share; index += 1) world.setLight(index, 1);
      world.emitWave(0, 0, 1.2);
    }
    if (now.phase === 'lost') {
      over = 'lost';
      layer.dataset.bar = 'off';
      host.music()?.quiet();
      lost.hidden = false;
      retry.focus({ preventScroll: true });
    } else if (now.phase === 'won') {
      over = 'won';
      quietTime = 0;
      hurried = false;
      layer.dataset.bar = 'off';
      stage.hero.motion.finished = true;
      const from = Math.ceil(clock.beats / 4 + 0.5) * 4;
      const song = memory.ending();
      const last = song[song.length - 1];
      restSeconds = Math.max(REST_SECONDS, ((from + last.beat + last.beats - clock.beats) * 60) / written.bpm);
      host.music()?.finale(from, song);
      host.reached('finale');
    }
  };
  const spot = rig.camera.position.clone();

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
      const before = seen;
      encounter.advance(seconds);
      seen = encounter.snapshot();
      compare(before, seen);
      if (over === 'no') {
        clock.sync(FIRST_BEAT + songBeat(seen));
        write();
      }
    }
    hitLock = Math.max(0, hitLock - seconds);
    clock.setBpm(written.bpm);
    motion.height = Math.max(0, heightOf(seen.heroY));
    // The shared poses are tuned for a stronger jump; this keeps their order.
    motion.velocityY = seen.velocityY;
    motion.grounded = seen.grounded;
    motion.hitLockSeconds = hitLock;
    motion.landingLockSeconds = 0;
    motion.pace = 0;
    motion.floor = 0;
    motion.jumps = seen.jumpsUsed;
    motion.beats = clock.beats;
    motion.energy = seen.lives / R.lives;
    stage.cues.finale = over === 'won' ? quietTime : -1;
    stage.ground = { beats: 0, perSecond: 0 };
    if (over === 'won') {
      const before = quietTime;
      quietTime += seconds * (hurried ? HURRY : 1);
      motion.height = 0;
      motion.grounded = true;
      motion.velocityY = 0;
      rig.pullBack = 0.3 * smoothstep(0.5, REST_SECONDS, quietTime);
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
    const solid = seen.invulnerability > 0.15 ? 0.86 : 1;
    hero.opacity += (solid - hero.opacity) * (1 - Math.exp(-seconds * 10));
    const far = 1 + 1.25 * rig.opening;
    hero.scale = far;
    shark.scale = far * (rig.opening > 0 ? 1 : 0.8);
    // He stays by the hero: the air ahead belongs to Chomper.
    shark.closeness = 0.62 * (1 - rig.opening);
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
      lost: () => over === 'lost',
      card: () => quietTime >= restSeconds
    },
    begin() {
      if (begun) return;
      rig.entry = 1;
      comeIn();
    },
    press() {
      if (over === 'won') hurried ||= quietTime > HURRY_AFTER;
      if (over !== 'no' || !encounter.jump()) return;
      const { jumpsUsed } = encounter.snapshot();
      if (host.audible()) audioCueBus.emit({ type: 'jump_player', intensity: jumpsUsed > 1 ? 1.4 : 1 });
      effects.dust(stage.hero.motion.height, 0.45);
    },
    release() {
      // The encounter's jump does not depend on how long it is held.
    },
    step,
    place(seconds) {
      const { value: time } = kit.uniforms.uTime;
      figure.update(seen, { time, seconds, calm: calm(), entry: rig.entry * (1 - rig.away), heroHeight: stage.hero.motion.height, far: rig.opening, resting: over === 'won' ? quietTime : -1 });
      const show = seen.phase === 'recovery' && seen.noteAvailable && over === 'no';
      if (show) offer(seen.notes);
      (course as { notes: readonly CourseNote[] }).notes = show ? some : none;
      notes.update(course, 0, time, kit.uniforms.uPulse.value, rig.camera, calm());
      effects.density = stage.particles;
      effects.calm = calm();
      effects.update(seconds, stage.hero.motion.height);
    },
    frame() {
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
    again: restart,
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
        autoplay: bot !== null
      };
    },
    dispose() {
      layer.replaceChildren();
      delete layer.dataset.bar;
    }
  };
};
