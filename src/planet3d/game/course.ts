import type {
  CourseHazard,
  CourseLedge,
  CourseNote,
  CourseRest,
  CourseView,
  WrittenPhrase,
  WrittenScore
} from '../contracts';
import { HERO_HEIGHT, PLANET_RADIUS } from '../content/worldConfig';
import { heightOfStep, midiOf, phraseBeats } from './notation';
import { singleJump } from './jumpPhysics';

export type { CourseHazard, CourseLedge, CourseNote, CourseRest, CourseView } from '../contracts';

/** Where a clean take-off is. Only the autopilot reads this. */
export interface PlannedJump {
  apexBeat: number;
  takeOffBeat: number;
}

/** One entry of the form, on the ground. */
export interface CoursePhrase {
  index: number;
  start: number;
  beats: number;
  /** 0, 1, 2: the thirds of the song. */
  movement: number;
  /** Null for an answer. */
  written: WrittenPhrase | null;
}

/** Half width and height that count as a touch. The drawings are larger. */
export const LOW_SHAPES: ReadonlyArray<{ halfWidth: number; height: number }> = [
  { halfWidth: 0.22, height: 0.45 },
  { halfWidth: 0.4, height: 0.36 }
];
/**
 * Something overhead: hit when the head is above its underside, so a runner
 * never touches it and a jumper does. Drawings hang no lower than `HANGS_AT`,
 * and the smallest hero is drawn `DRAWN_HEAD` tall as he goes up, less than
 * `HERO_HEIGHT`: the underside makes up for it, so that nobody is hit while
 * there is still air to be seen between the two.
 */
export const HANGS_AT = 2.2;
export const DRAWN_HEAD = 1.35;
export const HIGH_SHAPE = { halfWidth: 0.4, underside: HERO_HEIGHT + HANGS_AT - DRAWN_HEAD, top: 4.5 };
export const lowShapeOf = (hazard: CourseHazard) => LOW_SHAPES[hazard.variant % LOW_SHAPES.length];

/** Exactly four steps of the scale, so one jump lands on it. */
export const LEDGE_HEIGHT = 1.04;
/** What a running hero reaches: feet - this, and head + this. */
export const NOTE_REACH_UP = 0.38;
export const RUNNING_REACH = HERO_HEIGHT + NOTE_REACH_UP;

export interface Course extends CourseView {
  readonly score: WrittenScore;
  /** World units of ground per beat. */
  readonly beatArc: number;
  readonly jumps: readonly PlannedJump[];
  /** Every entry of the form, whether or not it has been laid. */
  readonly phrases: readonly CoursePhrase[];
  /** Notes in the whole song. */
  readonly noteCount: number;
  /** Lays phrases until `beat` is covered. */
  extend(beat: number): void;
  phraseAt(beat: number): CoursePhrase | undefined;
  /** Forgets everything before `beat`. */
  trim(beat: number): void;
  /** Takes the hazards out of the next phrase from `beat` on; its notes stay. */
  soften(beat: number): void;
  /** Takes away what is still ahead, for the finale. */
  clearAhead(): void;
}

const isLow = (hazard: CourseHazard) => hazard.form === 'low';

/** The written score, laid on the ground from `start` on. The song is the level. */
export const createCourse = (score: WrittenScore, start: number): Course => {
  const length = phraseBeats(score);
  const beatAngle = (Math.PI * 2) / score.beatsPerLap;
  const phrases: CoursePhrase[] = score.form.map((id, index) => ({
    index,
    start: start + index * length,
    beats: length,
    movement: Math.floor((index * 3) / score.form.length),
    written: id === 'R' ? null : score.phrases[id]
  }));
  const end = start + phrases.length * length;
  let notes: CourseNote[] = [];
  let rests: CourseRest[] = [];
  let hazards: CourseHazard[] = [];
  let ledges: CourseLedge[] = [];
  let jumps: PlannedJump[] = [];
  let laid = 0;
  let nextId = 1;
  const gentle = new Set<number>();

  const leap = (top: number, hazard: 'thorns' | 'snag' | undefined, open: boolean) => {
    jumps.push({ apexBeat: top, takeOffBeat: top - (singleJump.rise * score.bpm) / 60 });
    if (!hazard || open) return;
    hazards.push({ id: nextId++, beat: top, form: 'low', variant: hazard === 'snag' ? 1 : 0, state: 'waiting' });
  };

  const lay = (phrase: CoursePhrase) => {
    const { written, start: from, index } = phrase;
    const open = gentle.has(index);
    if (!written) {
      // Nothing to catch while the world sings, but the thumb is not left idle:
      // one leap, on the bar line in the middle.
      leap(from + score.meter, 'thorns', open);
      return;
    }
    for (const { top, hazard } of written.leaps) leap(from + top, hazard, open);
    if (!open) {
      for (const beat of written.crowns) {
        hazards.push({ id: nextId++, beat: from + beat, form: 'high', variant: 0, state: 'waiting' });
      }
    }
    hazards.sort((a, b) => a.beat - b.beat);
    if (written.ledge) {
      const [ledgeFrom, ledgeTo] = written.ledge;
      ledges.push({ id: nextId++, from: from + ledgeFrom, to: from + ledgeTo, height: LEDGE_HEIGHT, state: 'waiting' });
    }
    for (const at of written.rests) rests.push({ id: nextId++, beat: from + at });
    written.notes.forEach((note, noteIndex) => {
      const beat = from + note.at;
      notes.push({
        id: nextId++,
        beat,
        beats: note.beats,
        value: note.value,
        symbol: written.marks[note.mark].symbol,
        step: note.step,
        midi: midiOf(score, note.step),
        height: heightOfStep(note.step),
        phrase: index,
        index: noteIndex,
        mark: note.mark,
        head: note.head,
        quiet: hazards.some((hazard) => isLow(hazard) && beat > hazard.beat && beat - hazard.beat <= 1),
        state: 'waiting'
      });
    });
  };

  return {
    score,
    beatAngle,
    beatArc: beatAngle * PLANET_RADIUS,
    start,
    end,
    phrases,
    noteCount: phrases.reduce((sum, { written }) => sum + (written?.notes.length ?? 0), 0),
    get notes() {
      return notes;
    },
    get rests() {
      return rests;
    },
    get hazards() {
      return hazards;
    },
    get ledges() {
      return ledges;
    },
    get jumps() {
      return jumps;
    },
    extend(beat) {
      while (laid < phrases.length && phrases[laid].start < beat) lay(phrases[laid++]);
    },
    phraseAt(beat) {
      return phrases[Math.floor((beat - start) / length)];
    },
    trim(beat) {
      // A held note stays until its value ends: its length is still on the ground.
      if (notes.length && notes[0].beat + notes[0].beats < beat) notes = notes.filter((note) => note.beat + note.beats >= beat);
      if (rests[0]?.beat < beat) rests = rests.filter((rest) => rest.beat >= beat);
      if (hazards[0]?.beat < beat) hazards = hazards.filter((hazard) => hazard.beat >= beat);
      if (ledges[0]?.to < beat) ledges = ledges.filter((ledge) => ledge.to >= beat);
      if (jumps[0]?.apexBeat < beat) jumps = jumps.filter((jump) => jump.apexBeat >= beat);
    },
    soften(beat) {
      const next = phrases.find((phrase) => phrase.start >= beat);
      if (!next) return;
      gentle.add(next.index);
      const to = next.start + next.beats;
      hazards = hazards.filter((hazard) => hazard.beat < next.start || hazard.beat >= to);
    },
    clearAhead() {
      notes = [];
      rests = [];
      hazards = [];
      ledges = [];
      jumps = [];
      laid = phrases.length;
    }
  };
};
