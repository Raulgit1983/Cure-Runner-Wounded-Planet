import { runnerConfig } from '@/game/content/runnerConfig';
import { BEAT_ANGLE, BEAT_ARC, HERO_HEIGHT } from '../content/worldConfig';
import { clamp01 } from '../core/random';
import { createCourse, hazardShape, type Course, type CourseHazard, type CourseNote } from './course';
import { MOVEMENT_BPM } from './coursePatterns';
import { createJumper, type Jumper } from './jumpPhysics';

/**
 * The rules of "Vuelta al planeta", with no picture and no sound: fixed steps
 * in, state and events out. Same seed and same taps give the same run.
 *
 * There is no way to lose. A hit costs a little time and at most two lights,
 * and never more than half of what was collected since the previous hit, so
 * the planet always ends up awake.
 */
export type Direction = readonly [number, number, number];

export type RunPhase = 'waiting' | 'running' | 'landing' | 'finale';

export type RunEvent =
  | { type: 'jump'; count: number }
  | { type: 'land'; power: number }
  | { type: 'collect'; note: CourseNote; light: number; collected: number; inARow: number }
  | { type: 'hit'; hazard: CourseHazard; dimmed: number[] }
  | { type: 'shield-ready' }
  | { type: 'shielded'; hazard: CourseHazard }
  | { type: 'cleared'; hazard: CourseHazard }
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
  /** Light of the planet, 0..1. In the last movement a note is half a light. */
  readonly light: number;
  readonly collected: number;
  readonly inARow: number;
  readonly bestInARow: number;
  readonly hits: number;
  readonly shield: boolean;
  readonly invulnerable: number;
  readonly hitLock: number;
  readonly landingLock: number;
  /** Starts the course: the first note is about two seconds away. */
  begin(): void;
  press(): void;
  release(): void;
  step(seconds: number): RunEvent[];
}

export interface RunOptions {
  /** Direction of every panel and hub, in the planet's own frame. */
  lights: readonly Direction[];
  seed: number;
  /** Beats already on the clock (the intro runs too). */
  startBeats?: number;
}

export const HORIZON_BEATS = 12;
const LEAD_IN_BEATS = 1;
export const HERO_HALF_WIDTH = 0.24;
const NOTE_REACH = 0.62;
const NOTE_REACH_UP = 0.38;
const HIT_LOCK = 0.55;
const LANDING_LOCK = 0.11;
const SLOW_SECONDS = 0.75;
const SLOWEST = 0.5;
const MAX_LOSS = 2;
const SHIELD_WINDOW = 10;
const GENTLE_AFTER_HITS = 3;
const GENTLE_WINDOW = 18;
/**
 * Lights are chosen ahead of the feet and a little to the viewer's side: by the
 * time the light has flown there, the panel is in the middle of the picture.
 */
const WAKE_AHEAD = 0.5;
const WAKE_NEARER = 0.2;
const BRAKE_SECONDS = 1.3;
/** Share of the light at which the second and the third movement begin. */
export const MOVEMENT_FROM: readonly number[] = [0.27, 0.58];
/**
 * Notes it takes to wake one light in each movement. The last one is the
 * fastest and the best looking, so it is the one that lasts.
 */
export const NOTES_PER_LIGHT: readonly number[] = [1, 1, 2];

export const createRunModel = (options: RunOptions): RunModel => {
  const { lights, seed } = options;
  const jumper = createJumper();
  const lit = new Set<number>();
  /** Order the lights came on in, so a hit dims the most recent ones. */
  const wakeLog: number[] = [];
  let beats = options.startBeats ?? 0;
  let course = createCourse(seed, Number.POSITIVE_INFINITY);
  let phase: RunPhase = 'waiting';
  let movement = 0;
  let bpm = MOVEMENT_BPM[0];
  let time = 0;
  let collected = 0;
  let inARow = 0;
  let bestInARow = 0;
  let sinceHit = 0;
  /** Notes gathered towards the next light. */
  let charge = 0;
  let hits = 0;
  let hitTimes: number[] = [];
  let recentHits: number[] = [];
  let needsBreath = false;
  let shield = false;
  let invulnerable = 0;
  let hitLock = 0;
  let landingLock = 0;
  let slow = 0;
  let brake = 0;
  /** One list, reused every step: whoever wants to keep it copies it. */
  const events: RunEvent[] = [];

  const tempo = () => {
    const stumble = slow > 0 ? SLOWEST + (1 - SLOWEST) * (1 - slow / SLOW_SECONDS) ** 2 : 1;
    const braking = phase === 'landing' || phase === 'finale' ? 1 - brake : 1;
    return bpm * stumble * braking;
  };

  const nearestUnlit = () => {
    const angle = beats * BEAT_ANGLE + WAKE_AHEAD;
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
    charge += 1;
    let light = -1;
    if (charge >= NOTES_PER_LIGHT[movement]) {
      charge = 0;
      light = nearestUnlit();
      lit.add(light);
      wakeLog.push(light);
    }
    events.push({ type: 'collect', note, light, collected, inARow });
    if (lit.size === lights.length) {
      phase = 'landing';
      course.clearAhead();
      jumper.settle();
      events.push({ type: 'complete' });
    }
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
    const loss = Math.min(MAX_LOSS, Math.floor(sinceHit / 2));
    sinceHit = 0;
    const dimmed = wakeLog.splice(wakeLog.length - loss, loss);
    for (const light of dimmed) lit.delete(light);
    events.push({ type: 'hit', hazard, dimmed });
    recentHits = [...recentHits.filter((at) => time - at < GENTLE_WINDOW), time];
    needsBreath = recentHits.length >= GENTLE_AFTER_HITS;
    hitTimes = [...hitTimes.filter((at) => time - at < SHIELD_WINDOW), time];
    if (hitTimes.length >= 2) {
      shield = true;
      hitTimes = [];
      events.push({ type: 'shield-ready' });
    }
  };

  const meet = () => {
    const feet = jumper.height;
    for (const note of course.notes) {
      if (note.state !== 'waiting') continue;
      const ahead = (note.beat - beats) * BEAT_ARC;
      if (ahead > NOTE_REACH) break;
      if (ahead < -NOTE_REACH) {
        note.state = 'missed';
        inARow = 0;
        continue;
      }
      const reached =
        note.height > feet - NOTE_REACH_UP && note.height < feet + HERO_HEIGHT + NOTE_REACH_UP;
      if (reached) collect(note);
      if (phase !== 'running') return;
    }
    for (const hazard of course.hazards) {
      if (hazard.state !== 'waiting') continue;
      const ahead = (hazard.beat - beats) * BEAT_ARC;
      const shape = hazardShape[hazard.kind];
      const reach = HERO_HALF_WIDTH + shape.halfWidth;
      if (ahead > reach) break;
      if (ahead < -reach) {
        hazard.state = 'cleared';
        events.push({ type: 'cleared', hazard });
      } else if (feet < shape.height && invulnerable <= 0) {
        touch(hazard);
      }
    }
  };

  const direct = () => {
    const gentle = needsBreath && time - recentHits[0] < GENTLE_WINDOW;
    const share = lit.size / lights.length;
    const wanted = share < MOVEMENT_FROM[0] ? 0 : share < MOVEMENT_FROM[1] ? 1 : 2;
    // A movement never goes back, even if a light dims at the border.
    course.extend(beats + HORIZON_BEATS, Math.max(movement, wanted), gentle);
    if (gentle) {
      recentHits = recentHits.slice(-1);
      needsBreath = false;
    }
    course.trim(beats - 3);
    const here = course.phraseAt(beats);
    if (!here) return;
    bpm = here.bpm;
    if (here.movement > movement) {
      movement = here.movement;
      events.push({ type: 'movement', movement });
    }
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
      return clamp01((lit.size + charge / NOTES_PER_LIGHT[movement]) / lights.length);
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
    get hitLock() {
      return hitLock;
    },
    get landingLock() {
      return landingLock;
    },
    begin() {
      if (phase !== 'waiting') return;
      phase = 'running';
      // On a bar line, so the song and the course agree.
      const start = Math.ceil((beats + LEAD_IN_BEATS) / 4) * 4;
      course = createCourse(seed, start);
      direct();
    },
    press() {
      if (phase === 'waiting' || phase === 'running') jumper.press();
    },
    release() {
      jumper.release();
    },
    step(seconds) {
      events.length = 0;
      time += seconds;
      invulnerable = Math.max(0, invulnerable - seconds);
      hitLock = Math.max(0, hitLock - seconds);
      landingLock = Math.max(0, landingLock - seconds);
      slow = Math.max(0, slow - seconds);
      beats += (seconds * tempo()) / 60;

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
        direct();
        meet();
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
