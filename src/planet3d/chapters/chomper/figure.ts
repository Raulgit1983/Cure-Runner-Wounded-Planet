import { Group, Vector3 } from 'three';
import type { ChomperSnapshot } from '@/game/systems/boss/ChomperEncounter';
import { CHOMPER_BITE_PATH, resolveChomperBitePoint } from '@/game/systems/boss/chomperBitePath';
import { PLANET_RADIUS } from '../../content/worldConfig';
import type { Kit } from '../../contracts';
import { clamp01, mix, smoothstep } from '../../core/random';
import { aheadOf, heightOf } from './arenaSpace';
import { createBody } from './body';
import { CONTROLS, poses, type BodyPose } from './bodyCurve';
import { createBreath } from './breath';
import { createGoldHead, createRedHead, type ChomperHead } from './heads';

/**
 * Chomper acts out what the rules say. One head, one verb: the gold one attacks
 * low, the red one pours high or bites. Each phase has a pose; springs carry
 * him from one to the next. Only the bite is tied to the rules point by point,
 * because there the head itself is what must be jumped.
 */
export interface FigureView {
  time: number;
  /** 0 between two fixed steps: nothing moves on by itself then. */
  seconds: number;
  calm: boolean;
  /** 1 on the entry screen: he looks from behind the three. */
  entry: number;
  heroHeight: number;
  /** 1 in the opening shot: seen from far away he is larger, and beside the hero. */
  far: number;
  /** A low, wide screen has no room for more height. */
  wide: boolean;
  /** Seconds since the last note, -1 before. */
  resting: number;
  /** Reduced motion: in this picture he already lies on the shore. */
  laid: boolean;
}
export interface ArenaFigure {
  readonly node: Group;
  update(snapshot: ChomperSnapshot, view: FigureView): void;
}

interface HeadAct {
  open: number;
  /** 1 = straight at the hero, 0 = towards the viewer. */
  aim: number;
  pitch: number;
  roll: number;
  /** Brighter than usual: this is the one that acts. */
  glow: number;
  shade: number;
}
interface Act {
  pose: BodyPose;
  /** How quickly he gets there, per second. */
  rate: number;
  red: HeadAct;
  gold: HeadAct;
}
const head = (open: number, aim: number, pitch = 0, roll = 0, glow = 0, shade = 1): HeadAct => ({ open, aim, pitch, roll, glow, shade });
/** The other head while one acts: lower, half shut, a little in the dark. */
const goldWaits = head(0.85, 1.1, 0.02, 0, 0, 0.94);
const redWaits = head(0.8, 0.45, 0.3, 0.1, 0, 0.74);

const acts = {
  rest: { pose: poses.rest, rate: 4.5, red: head(0.86, 0.3, 0.02), gold: head(1, 1.12, -0.1) },
  curious: { pose: poses.curious, rate: 4, red: head(0.72, 0.5, 0.05), gold: head(0.9, 1, -0.1) },
  lowWarn: { pose: poses.goldDrawn, rate: 7, red: redWaits, gold: head(0.3, 1.1, 0.1, 0, 0.35) },
  lowStrike: { pose: poses.goldSwept, rate: 15, red: redWaits, gold: head(1.15, 1.1, 0.02, 0, 0.35) },
  lowSpent: { pose: poses.goldSpent, rate: 5, red: head(0.75, 0.3, 0.05), gold: head(0.85, 1, 0.42, 0.15) },
  highWarn: { pose: poses.redReared, rate: 7, red: head(0.05, 0.98, -0.3, 0, 0.35), gold: goldWaits },
  highStrike: { pose: poses.redPouring, rate: 14, red: head(1.06, 0.72, 0.02, 0, 0.35), gold: goldWaits },
  highSpent: { pose: poses.redSpent, rate: 5, red: head(0.62, 0.35, 0.4, 0.12), gold: head(0.85, 1.05, 0.05) },
  biteWarn: { pose: poses.redFlower, rate: 7.5, red: head(1.1, 0.12, 0.02, 0, 0.35), gold: goldWaits },
  biteStage: { pose: poses.redStage, rate: 14, red: head(0.95, 0.75, 0, 0, 0.35), gold: goldWaits },
  biteReach: { pose: poses.redBitten, rate: 15, red: head(0.7, 0.92, 0, 0, 0.35), gold: goldWaits },
  biteSpent: { pose: poses.redSpent, rate: 5.5, red: head(0.55, 0.35, 0.45, -0.2), gold: head(0.85, 1.05, 0.05) },
  /** Won. First both turn to us; then they lie down. */
  still: { pose: poses.rest, rate: 3, red: head(0.9, 0.05, 0.1), gold: head(0.9, 1, 0.05) },
  /** The red neck bows forward and the gold one makes room, so the red head covers it for a moment only on the way down. */
  settling: { pose: poses.redPouring, rate: 3, red: head(0.4, 0.75, 0.15), gold: head(0.6, 1, 0.3) },
  asleep: { pose: poses.asleep, rate: 1.8, red: head(0, 0.95, 0, 0, 0, 0.96), gold: head(0.3, 0.95, 0.55, 0, 0, 0.96) }
} satisfies Record<string, Act>;

/** The jaws reach this far in front of the ball: they, not it, are the danger. */
const JAW_REACH = 0.92;
/** As far aside as the picture reaches; the rule's point is beyond it only at first. */
const BITE_FROM = 3.75;
/** The head skims the ground instead of going into it. */
const BITE_LIFT = 0.34;
/** Reduced motion: he leans towards the hero, he does not cross the picture. */
const CALM_REACH = 0.32;

/** On the entry screen he looks over the three from farther back, so both heads are seen. */
const ENTRY_SMALLER = 0.32;
const ENTRY_PLACE = [0.6, -0.4, -2.2] as const;

const choose = (s: ChomperSnapshot, { entry, resting, calm, laid }: FigureView): Act => {
  // Reduced motion: he shows himself, and the next picture has him asleep. No way down.
  if (resting >= 0 && calm) return laid ? acts.asleep : acts.still;
  if (resting >= 0) return resting < 0.7 ? acts.still : resting < 1.6 ? acts.settling : acts.asleep;
  if (s.phase === 'warning') return s.attack === 'low-wave' ? acts.lowWarn : s.attack === 'high-burst' ? (s.phaseProgress < 0.8 ? acts.highWarn : acts.highStrike) : acts.biteWarn;
  if (s.phase === 'attack') {
    if (s.attack === 'low-wave') return s.phaseProgress < 0.72 ? acts.lowStrike : acts.lowSpent;
    if (s.attack === 'high-burst') return s.phaseProgress < 0.7 ? acts.highStrike : acts.highSpent;
    return s.phaseProgress < CHOMPER_BITE_PATH.stageProgress ? acts.biteStage : s.phaseProgress < 0.66 ? acts.biteReach : acts.biteSpent;
  }
  if (s.phase === 'recovery') {
    if (s.phaseElapsed > 1.5) return acts.rest;
    return s.attack === 'low-wave' ? acts.lowSpent : s.attack === 'high-burst' ? acts.highSpent : acts.biteSpent;
  }
  return s.phase === 'ready' && entry > 0.4 ? acts.curious : acts.rest;
};

/** A spring without bounce, for one number that is kept in an array. */
const spring = (value: Float32Array, speed: Float32Array, i: number, goal: number, rate: number, seconds: number) => {
  speed[i] += ((goal - value[i]) * rate * rate - 2 * rate * speed[i]) * seconds;
  value[i] += speed[i] * seconds;
};
const OPEN = 0, YAW = 1, PITCH = 2, ROLL = 3, GLOW = 4, SHADE = 5;

export const createArenaFigure = (kit: Kit): ArenaFigure => {
  const node = new Group();
  const toy = new Group();
  toy.position.y = PLANET_RADIUS;
  const body = createBody(kit);
  const red = createRedHead(kit);
  const gold = createGoldHead(kit);
  const breath = createBreath(kit);
  toy.add(body.node, red.toy.node, gold.toy.node);
  node.add(toy, breath.node);

  const points = new Float32Array(poses.rest);
  const speeds = new Float32Array(points.length);
  /** What is drawn: the springs plus breathing and the exact bite. */
  const shown = new Float32Array(points);
  const heads = [
    { model: red, act: 'red' as const, control: 0, value: new Float32Array([0.8, -0.6, 0, 0, 0, 1]), speed: new Float32Array(6) },
    { model: gold, act: 'gold' as const, control: CONTROLS - 1, value: new Float32Array([0.9, -1, 0, 0, 0, 1]), speed: new Float32Array(6) }
  ];
  const mouth = new Vector3();
  let lit = 0;
  let wasLaid = false;

  /** Moves a neck by its head; the coil stays where it is. */
  const pull = (control: number, x: number, y: number, z: number) => {
    const way = control === 0 ? 1 : -1;
    const reach = control === 0 ? 12 : 7;
    for (let i = 0; i < reach; i += 1) {
      const share = (1 - i / reach) ** 1.5;
      const at = (control + way * i) * 3;
      shown[at] += x * share;
      shown[at + 1] += y * share;
      shown[at + 2] += z * share;
    }
  };

  const poseHead = (entry: (typeof heads)[number], act: Act, s: ChomperSnapshot, view: FigureView) => {
    const { model, control, value, speed } = entry;
    const wanted: HeadAct = act[entry.act];
    const x = shown[control * 3];
    const y = shown[control * 3 + 1];
    const z = shown[control * 3 + 2];
    const across = Math.hypot(x, z);
    const toHero = Math.atan2(-x, -z);
    // The way to the hero passes on the viewer's side, never behind.
    const yaw = mix(-0.32, toHero > 0 ? toHero - Math.PI * 2 : toHero, wanted.aim);
    const down = Math.atan2(y - (0.8 + view.heroHeight * 0.6), across) * wanted.aim * 0.7;
    const { seconds, calm, time } = view;
    if (seconds > 0) {
      const rate = Math.max(5, act.rate * 1.2);
      let turn = 0;
      let { open } = wanted;
      if (entry.act === 'red' && s.attack === 'bite-lunge' && view.resting < 0) {
        // Two slow shakes of the head before the bite.
        if (s.phase === 'warning' && !calm) turn = Math.sin(smoothstep(0.25, 0.95, s.phaseProgress) * Math.PI * 4) * 0.3;
        if (s.phase === 'attack') open = s.phaseProgress < 0.44 ? 1 : 0.02;
      } else if (view.resting < 0 && (s.phase === 'ready' || s.phase === 'recovery')) {
        open += (calm ? 0.02 : 0.07) * Math.sin(time * 2 + control);
      }
      spring(value, speed, OPEN, open, rate * 1.5, seconds);
      spring(value, speed, YAW, yaw + turn, rate, seconds);
      spring(value, speed, PITCH, wanted.pitch + down, rate, seconds);
      spring(value, speed, ROLL, wanted.roll, rate, seconds);
      spring(value, speed, GLOW, wanted.glow, 7, seconds);
      spring(value, speed, SHADE, wanted.shade, 7, seconds);
    }
    model.open = value[OPEN];
    model.root.rotation.set(value[PITCH], value[YAW], value[ROLL], 'YXZ');
    model.root.position.set(x, y, z);
    // The swirl looks at the hero wherever the head points.
    const off = toHero - value[YAW];
    model.gazeX = Math.max(-1, Math.min(1, Math.sin(off) * 1.3));
    model.gazeY = Math.max(-1, Math.min(1, -(y - 0.8 - view.heroHeight) / 4));
    model.toy.glow = value[GLOW];
    model.toy.shade = value[SHADE];
    model.pose();
  };

  /** Where the line and the ink begin: the middle of the head that acts. */
  const mouthOf = (model: ChomperHead, forward: number) => {
    model.root.getWorldDirection(mouth).multiplyScalar(forward).add(model.root.position);
    return mouth;
  };

  return {
    node,
    update(s, view) {
      const { seconds, time, calm } = view;
      const act = choose(s, view);
      node.rotation.y = -0.95 * view.far;
      const behind = smoothstep(0, 1, view.entry);
      const grown = (view.wide ? -0.15 : 0.45) * view.far - ENTRY_SMALLER * behind;
      node.scale.setScalar(1 + grown);
      node.position.set(ENTRY_PLACE[0] * behind, ENTRY_PLACE[1] * behind - PLANET_RADIUS * grown, ENTRY_PLACE[2] * behind);
      if (seconds > 0) {
        const rate = calm ? act.rate * 0.7 : act.rate;
        const { laid } = view;
        if (laid && !wasLaid) {
          points.set(act.pose);
          speeds.fill(0);
        }
        for (let i = 0; i < points.length; i += 1) spring(points, speeds, i, act.pose[i], rate, seconds);
        lit += (s.notes / 6 - lit) * (1 - Math.exp(-seconds * 2.5));
      }
      shown.set(points);
      // Both heads sway, never together.
      const sway = calm ? 0.25 : view.resting >= 1.1 ? 0.12 : s.phase === 'attack' ? 0.3 : 1;
      const beat = time * 2;
      pull(0, Math.sin(beat) * 0.1 * sway, Math.sin(beat * 0.9 + 1) * 0.1 * sway, 0);
      pull(CONTROLS - 1, Math.sin(beat + 2.6) * 0.08 * sway, Math.sin(beat * 0.9 + 3.8) * 0.1 * sway, 0);
      if (s.attack === 'bite-lunge' && s.phase === 'attack') {
        // From the moment the rule can touch the hero, the jaws are where it says.
        const p = s.phaseProgress;
        const grip = smoothstep(0.18, CHOMPER_BITE_PATH.stageProgress, p) * smoothstep(0.86, 0.66, p);
        const point = resolveChomperBitePoint(p);
        const x = aheadOf(point.x);
        const ahead = Math.min(BITE_FROM, (calm ? mix(2.5, x, CALM_REACH) : x) + JAW_REACH);
        pull(0, (ahead - shown[0]) * grip, (Math.max(0.4, heightOf(point.y)) + BITE_LIFT - shown[1]) * grip, -shown[2] * grip);
      }
      for (const entry of heads) poseHead(entry, act, s, view);
      if (view.laid && !wasLaid && seconds > 0) {
        // The heads run to the end of their turn before anybody sees them.
        const ahead = { ...view, seconds: 1 / 30 };
        for (let i = 0; i < 60; i += 1) for (const entry of heads) poseHead(entry, act, s, ahead);
      }
      if (seconds > 0) wasLaid = view.laid;

      body.lit = lit;
      body.throat = s.attack === 'high-burst' && s.phase === 'warning' ? clamp01(s.phaseProgress / 0.8) : 0;
      body.redShade = heads[0].value[SHADE] + heads[0].value[GLOW] * 0.5;
      body.goldShade = heads[1].value[SHADE] + heads[1].value[GLOW] * 0.5;
      body.sleep = smoothstep(2, 5, view.resting);
      body.place(shown, time, calm);
      breath.update(s, s.attack === 'low-wave' ? mouthOf(gold, 0.75) : mouthOf(red, 0.55), time, calm);
    }
  };
};
