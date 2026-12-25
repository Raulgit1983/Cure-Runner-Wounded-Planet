import { HERO_HEIGHT } from '../content/worldConfig';
import { createRandom } from '../core/random';
import {
  BREATH_EVERY,
  breathPhrases,
  movementPhrases,
  MOVEMENT_BPM,
  openingPhrases,
  PHRASE_BEATS,
  type HazardKind,
  type PhrasePlan
} from './coursePatterns';
import { doubleJump, heightAt, singleJump } from './jumpPhysics';

export interface CourseNote {
  id: number;
  beat: number;
  /** Centre of the note above the ground. */
  height: number;
  /** Two drawn silhouettes: a single quaver and a beamed pair. */
  shape: 'single' | 'pair';
  /** Comes down behind a hazard: it must not outshine it from afar. */
  quiet: boolean;
  state: 'waiting' | 'collected' | 'missed';
}

export interface CourseHazard {
  id: number;
  beat: number;
  kind: HazardKind;
  state: 'waiting' | 'cleared' | 'touched';
}

/** Where a clean take-off is. Only the autopilot reads this. */
export interface PlannedJump {
  apexBeat: number;
  takeOffBeat: number;
  double: boolean;
  bpm: number;
}

export interface CoursePhrase {
  id: string;
  start: number;
  movement: number;
  bpm: number;
}

/** Half width and height that count as a touch. The drawings are larger. */
export const hazardShape: Record<HazardKind, { halfWidth: number; height: number }> = {
  thorns: { halfWidth: 0.22, height: 0.45 },
  snag: { halfWidth: 0.4, height: 0.36 }
};

/** Chest height: where a note meets the hero on the ground or on an arc. */
export const BODY_CENTRE = HERO_HEIGHT * 0.5;
const GROUND_NOTE = 0.78;

export interface Course {
  readonly notes: readonly CourseNote[];
  readonly hazards: readonly CourseHazard[];
  readonly jumps: readonly PlannedJump[];
  readonly phrases: readonly CoursePhrase[];
  /** Lays phrases until `beat` is covered. */
  extend(beat: number, movement: number, gentle: boolean): void;
  phraseAt(beat: number): CoursePhrase | undefined;
  /** Forgets everything before `beat`. */
  trim(beat: number): void;
  /** Takes away what is still ahead, for the finale. */
  clearAhead(): void;
}

export const createCourse = (seed: number, startBeat: number): Course => {
  const random = createRandom(seed);
  let notes: CourseNote[] = [];
  let hazards: CourseHazard[] = [];
  let jumps: PlannedJump[] = [];
  let phrases: CoursePhrase[] = [];
  let nextBeat = startBeat;
  let count = 0;
  let nextId = 1;
  let lastPlan = '';

  const choose = (movement: number, gentle: boolean): PhrasePlan => {
    if (count < openingPhrases.length) return openingPhrases[count];
    const breath = gentle || (count + 1) % BREATH_EVERY === 0;
    const pool = (breath ? breathPhrases : movementPhrases[movement]).filter(
      (plan) => plan.id !== lastPlan
    );
    return pool[Math.floor(random() * pool.length)];
  };

  const lay = (plan: PhrasePlan, movement: number) => {
    const start = nextBeat;
    const bpm = MOVEMENT_BPM[movement];
    const beatsPerSecond = bpm / 60;
    phrases.push({ id: plan.id, start, movement, bpm });
    const placed: Array<Omit<CourseNote, 'id' | 'state'>> = plan.ground.map((beat) => ({
      beat: start + beat,
      height: GROUND_NOTE,
      shape: 'single',
      quiet: false
    }));
    for (const jump of plan.jumps) {
      const trace = jump.double ? doubleJump : singleJump;
      const apexBeat = start + jump.apex;
      jumps.push({
        apexBeat,
        takeOffBeat: apexBeat - trace.rise * beatsPerSecond,
        double: jump.double === true,
        bpm
      });
      for (const offset of jump.notes) {
        placed.push({
          beat: apexBeat + offset,
          height: BODY_CENTRE + heightAt(trace, trace.rise + offset / beatsPerSecond),
          shape: offset === 0 ? 'pair' : 'single',
          quiet: jump.hazard !== undefined && offset > 0
        });
      }
      if (jump.hazard) {
        hazards.push({ id: nextId++, beat: apexBeat, kind: jump.hazard, state: 'waiting' });
      }
    }
    placed.sort((a, b) => a.beat - b.beat);
    for (const note of placed) notes.push({ ...note, id: nextId++, state: 'waiting' });
    lastPlan = plan.id;
    nextBeat += PHRASE_BEATS;
    count += 1;
  };

  return {
    get notes() {
      return notes;
    },
    get hazards() {
      return hazards;
    },
    get jumps() {
      return jumps;
    },
    get phrases() {
      return phrases;
    },
    extend(beat, movement, gentle) {
      while (nextBeat < beat) lay(choose(movement, gentle), movement);
    },
    phraseAt(beat) {
      return phrases.find((phrase) => beat >= phrase.start && beat < phrase.start + PHRASE_BEATS);
    },
    trim(beat) {
      if (notes[0]?.beat < beat) notes = notes.filter((note) => note.beat >= beat);
      if (hazards[0]?.beat < beat) hazards = hazards.filter((hazard) => hazard.beat >= beat);
      if (jumps[0]?.apexBeat < beat) jumps = jumps.filter((jump) => jump.apexBeat >= beat);
      if (phrases[0] && phrases[0].start + PHRASE_BEATS < beat) phrases = phrases.slice(1);
    },
    clearAhead() {
      notes = [];
      hazards = [];
      jumps = [];
    }
  };
};
