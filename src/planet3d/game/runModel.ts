import { runnerConfig } from '@/game/content/runnerConfig';
import type { CourseHazard, CourseNote, Direction, WrittenScore } from '../contracts';
import { HERO_HEIGHT } from '../content/worldConfig';
import { clamp01 } from '../core/random';
import {
  createCourse,
  HIGH_SHAPE,
  lowShapeOf,
  NOTE_REACH_UP,
  RUNNING_REACH,
  type Course,
  type CoursePhrase
} from './course';
import { createJumper, type Jumper } from './jumpPhysics';
import { LATE_LIMIT } from './notation';

/**
 * The rules of a run, with no picture and no sound: fixed steps in, state and
 * events out. The written song is the course, so the same taps give the same
 * run, and it ends at the last bar line whatever was collected.
 *
 * There is no way to lose. A hit costs a little time and at most two lights,
 * and never more than half of what was collected since the previous hit; the
 * finale lights whatever is still dark.
 */
export type RunPhase = 'waiting' | 'running' | 'landing' | 'finale';

export type RunEvent =
  | { type: 'jump'; count: number }
  | { type: 'land'; power: number }
  /** `lights`: woken by this note, usually one or none. `touch`: beat of the touch. */
  | { type: 'collect'; note: CourseNote; lights: number[]; touch: number; collected: number; inARow: number }
  | { type: 'hit'; hazard: CourseHazard; dimmed: number[] }
  | { type: 'shield-ready' }
  | { type: 'shielded'; hazard: CourseHazard }
  | { type: 'cleared'; hazard: CourseHazard }
  /** This entry of the form starts in half a beat. */
  | { type: 'phrase'; phrase: CoursePhrase }
  /** It is over, and none of its notes can be caught any more. */
  | { type: 'passed'; phrase: CoursePhrase }
  | { type: 'movement'; movement: number }
  | { type: 'complete' }
  | { type: 'finale' };

export interface RunModel {
  readonly phase: RunPhase;
  /** Ground run so far, in beats. */
  readonly beats: number;
  /** Beats per minute right now, including the slow moment after a hit. */
  readonly tempo: number;
  readonly movement: number;
  readonly jumper: Jumper;
  readonly course: Course;
  readonly lit: ReadonlySet<number>;
  /** Light of the world, 0..1. */
  readonly light: number;
  readonly collected: number;
  readonly inARow: number;
  readonly bestInARow: number;
  readonly hits: number;
  readonly shield: boolean;
  readonly invulnerable: number;
  /** Seconds left in which nothing can hit him because he has just come back. */
  readonly grace: number;
  readonly hitLock: number;
  readonly landingLock: number;
  /** Beat where the hero comes to rest: the found object stands there. */
  readonly goal: number;
  /** Starts the course after one whole empty bar, on a bar line. */
  begin(): void;
  press(): void;
  release(): void;
  /** Whoever comes back from a pause first has to find himself: nothing hits him for a moment. */
  welcomeBack(): void;
  step(seconds: number): RunEvent[];
}

export interface RunOptions {
  score: WrittenScore;
  /** Direction of every light, in the ground's own frame. */
  lights: readonly Direction[];
  /** Beats already on the clock (the intro runs too). */
  startBeats?: number;
}

export const HORIZON_BEATS = 12;
export const HERO_HALF_WIDTH = 0.24;
/** A note may be taken this far ahead; its sound still waits for its beat. */
export const NOTE_REACH = 0.62;
/** Time to look for the hero and still jump over what was already upon him. */
export const GRACE_SECONDS = 1.5;
const HIT_LOCK = 0.55;
const LANDING_LOCK = 0.11;
const SLOW_SECONDS = 0.75;
const SLOWEST = 0.5;
const MAX_LOSS = 2;
const SHIELD_WINDOW = 10;
const GENTLE_AFTER_HITS = 3;
const GENTLE_WINDOW = 18;
/** A softened phrase is still behind the curve of the ground. */
const GENTLE_AHEAD = 6;
/**
 * Lights are chosen ahead of the feet and a little to the viewer's side: by the
 * time the light has flown there, the panel is in the middle of the picture.
 */
const WAKE_AHEAD = 0.5;
const WAKE_NEARER = 0.2;
const BRAKE_SECONDS = 1.3;
const PHRASE_NOTICE = 0.5;

export const createRunModel = (options: RunOptions): RunModel => {
  const { lights, score } = options;
  const jumper = createJumper();
  const lit = new Set<number>();
  /** Order the lights came on in, so a hit dims the most recent ones. */
  const wakeLog: number[] = [];
  let beats = options.startBeats ?? 0;
  let course = createCourse(score, Number.POSITIVE_INFINITY);
  let phase: RunPhase = 'waiting';
  let movement = 0;
  let announced = 0;
  let passed = 0;
  let time = 0;
  let collected = 0;
  let inARow = 0;
  let bestInARow = 0;
  let sinceHit = 0;
  /** Light gathered towards the next panel. */
  let charge = 0;
  let hits = 0;
  let hitTimes: number[] = [];
  let recentHits: number[] = [];
  let shield = false;
  let invulnerable = 0;
  let grace = 0;
  let hitLock = 0;
  let landingLock = 0;
  let slow = 0;
  let brake = 0;
  /** One list, reused every step: whoever wants to keep it copies it. */
  const events: RunEvent[] = [];

  const tempo = () => {
    const stumble = slow > 0 ? SLOWEST + (1 - SLOWEST) * (1 - slow / SLOW_SECONDS) ** 2 : 1;
    const braking = phase === 'landing' || phase === 'finale' ? 1 - brake : 1;
    return score.bpm * stumble * braking;
  };

  const nearestUnlit = () => {
    const angle = beats * course.beatAngle + WAKE_AHEAD;
    const x = Math.sin(angle);
    const y = Math.cos(angle);
    let best = -1;
    let closest = -2;
    for (let index = 0; index < lights.length; index += 1) {
      if (lit.has(index)) continue;
      const near = lights[index][0] * x + lights[index][1] * y + lights[index][2] * WAKE_NEARER;
      if (near > closest) {
        closest = near;
        best = index;
      }
    }
    return best;
  };

  const collect = (note: CourseNote) => {
    note.state = 'collected';
    collected += 1;
    inARow += 1;
    sinceHit += 1;
    bestInARow = Math.max(bestInARow, inARow);
    charge += lights.length / course.noteCount;
    const woken: number[] = [];
    while (charge >= 1 - 1e-9 && lit.size < lights.length) {
      charge -= 1;
      const light = nearestUnlit();
      lit.add(light);
      wakeLog.push(light);
      woken.push(light);
    }
    events.push({ type: 'collect', note, lights: woken, touch: beats, collected, inARow });
  };

  const touch = (hazard: CourseHazard) => {
    hazard.state = 'touched';
    invulnerable = runnerConfig.obstacle.invulnerabilitySeconds;
    if (shield) {
      shield = false;
      hitTimes = [];
      events.push({ type: 'shielded', hazard });
      return;
    }
    hits += 1;
    inARow = 0;
    hitLock = HIT_LOCK;
    slow = SLOW_SECONDS;
    const loss = Math.min(MAX_LOSS, Math.floor(sinceHit / 2), wakeLog.length);
    sinceHit = 0;
    const dimmed = wakeLog.splice(wakeLog.length - loss, loss);
    for (const light of dimmed) lit.delete(light);
    events.push({ type: 'hit', hazard, dimmed });
    recentHits = [...recentHits.filter((at) => time - at < GENTLE_WINDOW), time];
    if (recentHits.length >= GENTLE_AFTER_HITS) {
      recentHits = recentHits.slice(-1);
      course.soften(beats + GENTLE_AHEAD);
    }
    hitTimes = [...hitTimes.filter((at) => time - at < SHIELD_WINDOW), time];
    if (hitTimes.length >= 2) {
      shield = true;
      hitTimes = [];
      events.push({ type: 'shield-ready' });
    }
  };

  /** Lets him land on a ledge from above; it lies down for whoever runs by. */
  const support = () => {
    let floor = 0;
    for (const ledge of course.ledges) {
      if (ledge.from > beats) break;
      if (ledge.to < beats || ledge.state === 'folded') continue;
      if (jumper.height >= ledge.height - 1e-3) {
        floor = ledge.height;
        if (jumper.grounded) ledge.state = 'mounted';
      } else if (jumper.grounded || jumper.velocityY > 0) {
        ledge.state = 'folded';
      }
    }
    jumper.floor = floor;
  };

  const meet = () => {
    const feet = jumper.height;
    for (const note of course.notes) {
      if (note.state !== 'waiting') continue;
      const ahead = note.beat - beats;
      if (ahead * course.beatArc > NOTE_REACH) break;
      if (-ahead > LATE_LIMIT) {
        note.state = 'missed';
        inARow = 0;
      } else if (note.height > feet - NOTE_REACH_UP && note.height < feet + RUNNING_REACH) {
        collect(note);
      }
    }
    for (const hazard of course.hazards) {
      if (hazard.state !== 'waiting') continue;
      const low = hazard.form === 'low';
      const shape = low ? lowShapeOf(hazard) : HIGH_SHAPE;
      const ahead = (hazard.beat - beats) * course.beatArc;
      const reach = HERO_HALF_WIDTH + shape.halfWidth;
      if (ahead < -reach) {
        hazard.state = 'cleared';
        events.push({ type: 'cleared', hazard });
      } else if (ahead <= reach && invulnerable <= 0 && grace <= 0) {
        const met = low
          ? feet < lowShapeOf(hazard).height
          : feet + HERO_HEIGHT > HIGH_SHAPE.underside && feet < HIGH_SHAPE.top;
        if (met) touch(hazard);
      }
    }
  };

  const direct = () => {
    course.extend(beats + HORIZON_BEATS);
    course.trim(beats - 3);
    const { phrases } = course;
    while (announced < phrases.length && beats >= phrases[announced].start - PHRASE_NOTICE) {
      const phrase = phrases[announced];
      announced += 1;
      events.push({ type: 'phrase', phrase });
      if (phrase.movement > movement) {
        movement = phrase.movement;
        events.push({ type: 'movement', movement });
      }
    }
    // The last phrase is over when the run is: its last note is a long one.
    while (
      passed < phrases.length &&
      beats >= Math.min(course.end, phrases[passed].start + phrases[passed].beats + LATE_LIMIT + 0.02)
    ) {
      events.push({ type: 'passed', phrase: phrases[passed] });
      passed += 1;
    }
    if (beats < course.end) return;
    phase = 'landing';
    course.clearAhead();
    jumper.settle();
    jumper.floor = 0;
    events.push({ type: 'complete' });
  };

  return {
    get phase() {
      return phase;
    },
    get beats() {
      return beats;
    },
    get tempo() {
      return tempo();
    },
    get movement() {
      return movement;
    },
    jumper,
    get course() {
      return course;
    },
    lit,
    get light() {
      return clamp01((lit.size + charge) / lights.length);
    },
    get collected() {
      return collected;
    },
    get inARow() {
      return inARow;
    },
    get bestInARow() {
      return bestInARow;
    },
    get hits() {
      return hits;
    },
    get shield() {
      return shield;
    },
    get invulnerable() {
      return invulnerable;
    },
    get grace() {
      return grace;
    },
    get hitLock() {
      return hitLock;
    },
    get landingLock() {
      return landingLock;
    },
    get goal() {
      return course.end + ((score.bpm / 60) * BRAKE_SECONDS) / 2;
    },
    begin() {
      if (phase !== 'waiting') return;
      phase = 'running';
      course = createCourse(score, (Math.ceil(beats / score.meter) + 1) * score.meter);
      direct();
    },
    press() {
      if (phase === 'waiting' || phase === 'running') jumper.press();
    },
    release() {
      jumper.release();
    },
    welcomeBack() {
      if (phase === 'running') grace = GRACE_SECONDS;
    },
    step(seconds) {
      events.length = 0;
      time += seconds;
      invulnerable = Math.max(0, invulnerable - seconds);
      grace = Math.max(0, grace - seconds);
      hitLock = Math.max(0, hitLock - seconds);
      landingLock = Math.max(0, landingLock - seconds);
      slow = Math.max(0, slow - seconds);
      beats += (seconds * tempo()) / 60;

      if (phase === 'running') support();
      const { jumped, landed } = jumper.step(seconds);
      if (jumped) {
        landingLock = 0;
        events.push({ type: 'jump', count: jumped });
      }
      if (landed > runnerConfig.jump.landingBurstVelocity) {
        landingLock = LANDING_LOCK;
        events.push({ type: 'land', power: clamp01(landed / runnerConfig.jump.maxFallSpeed) });
      }

      if (phase === 'running') {
        meet();
        direct();
      } else if (phase === 'landing' || phase === 'finale') {
        brake = Math.min(1, brake + seconds / BRAKE_SECONDS);
        if (phase === 'landing' && jumper.grounded && brake >= 0.55) {
          phase = 'finale';
          events.push({ type: 'finale' });
        }
      }
      return events;
    }
  };
};
