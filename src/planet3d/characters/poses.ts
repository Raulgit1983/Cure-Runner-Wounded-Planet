import type { HeroMotion } from '../contracts';
import { UNITS_PER_PIXEL } from '../game/jumpPhysics';
import { clamp01, createRandom, smoothstep } from '../core/random';
import { createSpring } from './springs';

/**
 * How the three move, as plain numbers: no three.js here, so that it can be
 * tested. The models in `hero/` only put these numbers on their pivots.
 *
 * They have no legs. They run by bouncing on their chin, as Mateo drew them:
 * two bounces to a beat, one landing on the beat and one on the half beat.
 */
export interface HeroPose {
  /** Height of the bounce, world units. */
  hop: number;
  /** Height of the body against its rest. It gets wider as it gets lower. */
  stretch: number;
  /** Radians towards the right of the picture, where he runs to. */
  lean: number;
  /** Radians of a whole turn about his own middle, the same way round. */
  roll: number;
  /** Radians the face turns from the lens towards the right. */
  turn: number;
  /** Radians the horns open outwards, and how far back they are swept. */
  hornsOpen: number;
  hornsBack: number;
  /** Both horns arrive late when the head tips over. */
  hornsLag: number;
  /** Radians each hand is raised (L = left in the picture). */
  handL: number;
  handR: number;
  /** Radians each hand swings to the front. */
  reachL: number;
  reachR: number;
  /** 0..1: the left hand at his cheek, where he was hit. */
  cheek: number;
  /** Open eye: 1 = as drawn, 0.08 = shut. */
  eye: number;
  /** Mouth and cheeks: 1 = as drawn. */
  mouth: number;
  /** Radians the brow gem tips. */
  gem: number;
  /** 0..1: the light of the finish. */
  glow: number;
  /** 0..1: light the eye and the gem have lost to Chomper. */
  tired: number;
}

/** What makes each one himself. */
export interface HeroStyle {
  /** The run: bounce in world units, share of squash, lean, sway from side to side. */
  hop: number;
  squash: number;
  lean: number;
  sway: number;
  /** Radians his face turns to where he runs. The wider his face, the less: both eyes, always. */
  turn: number;
  /** Radians the hands swing. */
  swing: number;
  /** Height of the body leaving the ground, going up and coming down. */
  takeoff: number;
  rise: number;
  fall: number;
  /** Landing: lowest height, seconds held, seconds to recover, times it goes past. */
  landing: { low: number; hold: number; recover: number; overshoots: number };
  /** In the air: hands going up and coming down, horns at the top. */
  handsUp: number;
  handsDown: number;
  hornsTop: number;
  gemTop: number;
  /** The second and the third jump. */
  trick: 'toss' | 'flap' | 'roll';
  trickSeconds: number;
  /** Radians he is thrown back by a hit; how he is thrown. */
  hit: { lean: number; roll: number; handL: number; cheek: number };
  /** Breaths per second while he waits. */
  breath: number;
  /** Lowest the open eye goes in a blink: Divu's is already laughing. */
  blink: number;
  /** Sway of the finish. */
  finishSway: number;
}

export const HERO_STYLES: Readonly<Record<'devi' | 'lovu' | 'divu', HeroStyle>> = {
  /** A small bull. */
  devi: {
    hop: 0.13, squash: 0.08, lean: 0.14, sway: 0.04, turn: 0.21, swing: 0.55,
    takeoff: 0.84, rise: 1.2, fall: 0.97,
    landing: { low: 0.72, hold: 0.06, recover: 0.2, overshoots: 1 },
    handsUp: -0.8, handsDown: 0.75, hornsTop: 0.25, gemTop: 0,
    trick: 'toss', trickSeconds: 0.42,
    hit: { lean: -0.24, roll: 0, handL: 0.5, cheek: 0 },
    breath: 0.3, blink: 0.08, finishSway: 0
  },
  /** A crate with opinions. */
  lovu: {
    hop: 0.065, squash: 0.04, lean: 0.05, sway: 0.09, turn: 0.22, swing: 0.26,
    takeoff: 0.9, rise: 1.1, fall: 1,
    landing: { low: 0.86, hold: 0.08, recover: 0.13, overshoots: 0 },
    handsUp: -0.34, handsDown: 1.25, hornsTop: 0, gemTop: 0.1,
    trick: 'flap', trickSeconds: 0.5,
    hit: { lean: -0.14, roll: 0, handL: 0.3, cheek: 1 },
    breath: 0.22, blink: 0.08, finishSway: 0
  },
  /** A rubber ball. */
  divu: {
    hop: 0.18, squash: 0.12, lean: 0.08, sway: 0.05, turn: 0.15, swing: 0,
    takeoff: 0.74, rise: 1.26, fall: 0.95,
    landing: { low: 0.62, hold: 0.04, recover: 0.3, overshoots: 2 },
    handsUp: 0, handsDown: 0, hornsTop: 0.12, gemTop: 0,
    trick: 'roll', trickSeconds: 0.46,
    hit: { lean: -0.08, roll: 0.5, handL: 0, cheek: 0 },
    breath: 0.42, blink: 0.7, finishSway: 0.2
  }
};

const TAU = Math.PI * 2;
const HIT_SECONDS = 0.55;
/** A landing at this speed (2D pixels per second) counts whole. */
const HARD_LANDING = 900;
/** More than this and the open eye slips over the edge of the body. */
export const MAX_TURN = 0.44;

export interface Bounce {
  hop: number;
  stretch: number;
  /** -1..1: which side this bounce is on. */
  side: number;
}

/** Where he is in the run at that beat. Comes from the beat alone, so it is never late. */
export const bounceAt = (style: Pick<HeroStyle, 'hop' | 'squash'>, beats: number, out: Bounce): Bounce => {
  const bounce = beats * 2;
  const phase = bounce - Math.floor(bounce);
  // The one on the half beat is a little lower: left, right, left, right.
  const second = Math.floor(bounce) % 2 !== 0;
  out.hop = style.hop * (second ? 0.75 : 1) * 4 * phase * (1 - phase);
  // Lowest just after the ground is met, tallest on the way over.
  out.stretch = 1 + style.squash * Math.sin(TAU * phase - 1.9);
  out.side = Math.cos(TAU * beats);
  return out;
};

/** Height of the body `seconds` after touching the ground. `power` 0..1. */
export const landingAt = ({ low, hold, recover, overshoots }: HeroStyle['landing'], seconds: number, power: number) => {
  const deep = (low - 1) * power;
  if (seconds < 0) return 1;
  if (seconds < hold) return 1 + deep * smoothstep(0, Math.min(hold, 0.035), seconds);
  const t = (seconds - hold) / recover;
  if (overshoots === 0) return 1 + deep * (1 - smoothstep(0, 1, t));
  // Past its rest once or twice, less every time.
  return 1 + deep * Math.exp(-2.1 * t) * Math.cos(Math.PI * t * 1.25) * (1 - smoothstep(overshoots * 0.8, overshoots * 1.6, t));
};

/** 0..1..0 of a hit, from the seconds the pose still has to last. */
export const hitAt = (left: number) => {
  const t = 1 - Math.min(HIT_SECONDS, left) / HIT_SECONDS;
  return left <= 0 ? 0 : smoothstep(0, 0.14, t) * (1 - smoothstep(0.5, 1, t));
};

/** He drops his head back and throws his horns forward, like a bull. 0..1 in, radians out. */
export const tossAt = (t: number) =>
  0.62 * Math.sin(Math.PI * clamp01((t - 0.22) / 0.78)) - 0.26 * Math.sin(Math.PI * clamp01(t / 0.34));

export interface HeroMover {
  readonly pose: Readonly<HeroPose>;
  /** `seconds` is 0 when the same moment is drawn again: then only the beat moves him. */
  update(motion: HeroMotion, seconds: number, calm: boolean): void;
}

export const createHeroMover = (style: HeroStyle, seed: number): HeroMover => {
  const pose: HeroPose = {
    hop: 0, stretch: 1, lean: 0, roll: 0, turn: 0, hornsOpen: 0, hornsBack: 0, hornsLag: 0,
    handL: 0, handR: 0, reachL: 0, reachR: 0, cheek: 0, eye: 1, mouth: 1, gem: 0, glow: 0, tired: 0
  };
  const random = createRandom(seed);
  const bounce: Bounce = { hop: 0, stretch: 1, side: 0 };

  const stretch = createSpring(1);
  const lean = createSpring();
  const turn = createSpring();
  const hornsTall = createSpring(1);
  const hornsLean = createSpring();
  const hornsBack = createSpring();
  const hornsOpen = createSpring();
  const handL = createSpring();
  const handR = createSpring();
  const gem = createSpring();
  /** How much of him runs, stands on the ground, and keeps time with the song. */
  const running = createSpring();
  const grounded = createSpring(1);
  const inTime = createSpring();

  let clock = random() * 3;
  let tired = 0;
  let glow = 0;
  let height = 0;
  let speed = 0;
  let wasGrounded = true;
  let jumps = 0;
  let lastBeats = 0;
  /** Seconds since each of these happened. */
  let sinceTakeoff = 9;
  let sinceLanding = 9;
  let sinceTrick = 9;
  let sinceFinish = 9;
  let finished = false;
  let landingPower = 0;
  let blinkIn = 1.4 + random() * 2.4;
  let blinks = 1;
  let glanceIn = 2 + random() * 3;
  let glanceTo = 0;

  const notice = (motion: HeroMotion, seconds: number) => {
    // The hops of the finish bring no speed of their own.
    const climbing = -(motion.height - height) / seconds / UNITS_PER_PIXEL;
    const now = motion.velocityY !== 0 ? motion.velocityY : climbing;
    const falling = speed;
    height = motion.height;
    speed = motion.grounded ? 0 : now;
    sinceTakeoff += seconds;
    sinceLanding += seconds;
    // Touching the ground in the middle of a turn, he finishes it quickly.
    sinceTrick += seconds * (motion.grounded ? 2.4 : 1);
    sinceFinish += seconds;
    if (wasGrounded && !motion.grounded && now < 0) sinceTakeoff = 0;
    if (motion.jumps > jumps && motion.jumps > 1) {
      sinceTakeoff = 0;
      sinceTrick = 0;
    }
    if (!wasGrounded && motion.grounded && falling > 40) {
      sinceLanding = 0;
      landingPower = Math.min(1, Math.max(0.4, falling / HARD_LANDING));
    }
    if (motion.finished && !finished) sinceFinish = 0;
    finished = motion.finished;
    jumps = motion.jumps;
    wasGrounded = motion.grounded;
  };

  const lookAlive = (seconds: number, busy: boolean) => {
    blinkIn -= seconds;
    if (blinkIn < -0.15) {
      blinks -= 1;
      if (blinks > 0) blinkIn = 0.06;
      else {
        blinkIn = 2.8 + random() * 3.2;
        blinks = random() < 0.2 ? 2 : 1;
      }
    }
    glanceIn -= seconds;
    if (glanceIn < -1.2) {
      glanceIn = 4 + random() * 3;
      glanceTo = random() < 0.5 ? -1 : 1;
    }
    if (busy) glanceIn = Math.max(glanceIn, 0.8);
  };
  /** 60 ms to shut, 90 ms to open again. */
  const eyeNow = () => {
    if (blinkIn > 0) return 1;
    const t = -blinkIn;
    return 1 - (1 - style.blink) * (t < 0.06 ? t / 0.06 : 1 - (t - 0.06) / 0.09);
  };

  return {
    pose,
    update(motion, seconds, calm) {
      const small = calm ? 0.3 : 1;
      const loose = calm ? 1 : 0.45;
      const quick = calm ? 0.4 : 1;
      if (seconds > 0) {
        notice(motion, seconds);
        clock += seconds;
        const beating = !motion.finished && motion.beats > lastBeats && motion.beats - lastBeats < 0.5;
        inTime.follow(beating ? 1 : 0, seconds, 8);
        lastBeats = motion.beats;
        running.follow(motion.finished ? 0 : smoothstep(0.02, 0.3, motion.pace), seconds, 12);
        grounded.follow(motion.grounded ? 1 : 0, seconds, motion.grounded ? 14 : 30);
        lookAlive(seconds, motion.pace > 0.05 || motion.finished || !motion.grounded);
      }
      const run = clamp01(running.value);
      const ground = clamp01(grounded.value);
      const idle = 1 - run;
      const air = motion.grounded ? 0 : 1;
      const up = air * smoothstep(40, 330, -speed);
      const down = air * smoothstep(60, 420, speed);
      const top = air * (1 - Math.max(up, down));
      const hit = hitAt(motion.hitLockSeconds);
      const finish = finished ? smoothstep(0, 0.4, sinceFinish) : 0;
      const trick = clamp01(sinceTrick / style.trickSeconds);
      const mid = Math.sin(Math.PI * trick);

      // --- the body
      bounceAt(style, motion.beats, bounce);
      const feet = run * ground;
      const waiting = idle * ground;
      if (seconds > 0) {
        let tall = 1 + (style.rise - 1) * up + (style.fall - 1) * down;
        if (sinceTakeoff < 0.05) tall = style.takeoff;
        // Two strokes of the paddles, and every one lifts him.
        if (style.trick === 'flap') tall += 0.1 * mid * Math.abs(Math.sin(TAU * trick));
        stretch.follow(calm ? 1 + (tall - 1) * 0.2 : tall, seconds, calm ? 14 : 40, calm ? 1 : 0.75);
        // Chomper's place: no running, but his body keeps the beat.
        const flinch = hit * style.hit.lean * (calm ? 0.6 : 1);
        const thrown = style.trick === 'toss' ? tossAt(trick) : style.trick === 'flap' ? 0.2 * Math.sin(TAU * trick) : 0;
        const forward = style.lean * (run * (0.35 + 0.65 * ground) + 0.5 * up - 0.3 * down);
        lean.follow(forward * (1 - hit) * (calm ? 0.6 : 1) + flinch + thrown * (calm ? 0.25 : 1), seconds, hit > 0 ? 30 : 20 * quick, calm ? 1 : 0.8);
        const facing = finished ? 0 : style.turn * (run + (idle * inTime.value > 0.5 ? 0.85 : 0.4) * idle);
        const glance = glanceIn < 0 ? 0.13 * glanceTo * idle * (finished ? 0 : 1) : 0;
        turn.follow(facing + glance - 0.12 * top, seconds, finished ? 12 : 7, 1);
      }
      const breath = Math.sin(TAU * style.breath * clock);
      const nod = calm ? 0 : waiting * clamp01(inTime.value) * (1 - finish);
      const landing = 1 + (landingAt(style.landing, sinceLanding, landingPower) - 1) * (calm ? 0.12 : 1);
      const bouncing = calm ? 0 : feet;
      pose.hop = bounce.hop * bouncing + bounce.hop * nod * 0.3;
      pose.stretch =
        stretch.value * landing * (1 + (bounce.stretch - 1) * (bouncing + nod * 0.5)) *
        (1 + 0.018 * breath * waiting * (calm ? 0.7 : 1));
      if (calm) pose.stretch = Math.min(1.04, Math.max(0.96, pose.stretch));

      // --- which way he tips
      const sway = calm ? 0.03 * Math.sin((TAU * motion.beats) / 4) * feet : style.sway * bounce.side * (feet + nod * 0.4);
      const dance = style.finishSway * finish * small * Math.sin(TAU * 0.5 * sinceFinish) * Math.max(0.35, 1 - sinceFinish / 9);
      pose.lean = lean.value + sway + dance;
      pose.roll = hit * style.hit.roll * (calm ? 0.2 : -1);
      if (style.trick === 'roll' && !calm && trick < 1) pose.roll += TAU * smoothstep(0, 1, trick);
      pose.turn = Math.min(MAX_TURN, Math.max(-MAX_TURN, turn.value));

      // --- what hangs from him and arrives late
      if (seconds > 0) {
        const now = pose.stretch + pose.hop * 0.5;
        hornsTall.follow(now, seconds, 13, loose);
        hornsLean.follow(pose.lean, seconds, 13, loose);
        hornsBack.follow(0.12 * up + 0.16 * feet - 0.1 * down + hit * 0.2 + (style.trick === 'toss' ? 0.5 * mid : 0), seconds, 16, loose);
        hornsOpen.follow(style.hornsTop * top + 0.14 * finish + tired * 0.36 - 0.05 * up, seconds, 13, loose);
        gem.follow(style.gemTop * top - 0.5 * lean.velocity * 0.1, seconds, 13, loose);

        const swing = style.swing * feet * small;
        const lag = style.trick === 'flap' ? 0.12 : 0;
        const stride = Math.sin(TAU * (motion.beats - lag));
        const flap = style.trick === 'flap' ? 1.5 * Math.abs(Math.sin(TAU * trick)) : style.trick === 'toss' ? 0.9 * mid : 0;
        const both = (style.handsUp * up + style.handsDown * (down + 0.45 * top)) * (calm ? 0.5 : 1) + flap * small - tired * 0.2 * idle;
        // Divu has cheeks there: they may only tremble, or they would sink into him.
        const settle = (landing - 1) * (style.trick === 'roll' ? -0.4 : -1.1);
        handL.follow(both + swing * stride + settle + hit * style.hit.handL, seconds, 22 * quick, calm ? 1 : 0.6);
        handR.follow(both - swing * stride + settle + finish * (style.trick === 'toss' ? 0.35 : 0), seconds, 22 * quick, calm ? 1 : 0.6);
        tired += (1 - motion.energy - tired) * (1 - Math.exp(-seconds * 6));
        const lit = finished ? smoothstep(0.45, 1.1, sinceFinish) : 0;
        glow += (lit - glow) * (1 - Math.exp(-seconds * 9));
      }
      const late = hornsTall.value - pose.stretch - pose.hop * 0.5;
      pose.hornsOpen = hornsOpen.value + Math.max(-0.2, Math.min(0.3, late * 1.5)) * small;
      pose.hornsLag = Math.max(-0.25, Math.min(0.25, (hornsLean.value - pose.lean) * 0.9)) * small;
      pose.hornsBack = hornsBack.value * small;
      const swingFront = Math.cos(TAU * motion.beats) * style.swing * feet * small;
      pose.handL = handL.value;
      pose.handR = handR.value;
      pose.reachL = swingFront;
      pose.reachR = -swingFront;
      pose.cheek = hit * style.hit.cheek;
      pose.gem = gem.value;

      // --- the face
      pose.eye = Math.max(style.blink, eyeNow() * (1 - 0.35 * hit) * (1 - 0.18 * tired));
      pose.mouth = 1 + 0.1 * hit + 0.05 * top + 0.04 * (landing < 1 ? (1 - landing) * 3 : 0);
      pose.glow = glow;
      pose.tired = tired;
    }
  };
};
