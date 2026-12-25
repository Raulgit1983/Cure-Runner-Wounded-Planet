import type Phaser from 'phaser';

import { runnerConfig } from '@/game/content/runnerConfig';
import type { LightMotes } from '@/game/systems/fx/LightMotes';
import type { RunnerLoopSnapshot } from '@/game/systems/runner/RunnerLoopSystem';
import { prefersReducedMotion } from '@/ui/reducedMotion';

const SUPPORT_OFFSET_Y = runnerConfig.visual.groundLineY - runnerConfig.hero.runY;
/** The drawn feet sit slightly behind the runner's collision point. */
const FOOT_X = runnerConfig.hero.screenX - 4;
/** 3 puffs per landing, so four landings overlap before a shape is reused. */
const DUST_SHAPES = 12;
/** At most two air jumps per flight, so two flights overlap. */
const RING_SHAPES = 4;
const DUST_SECONDS = 0.36;
const RING_SECONDS = 0.3;
const RING_WIDTH = 58;
const LAST_RING_WIDTH = 32;
const LANDING_EPSILON = 0.001;
/** Just behind the hero (5), so marks peek out around his feet, never over his face. */
const MARK_DEPTH = 4.96;
const NOTE_POP_DEPTH = 5.08;
const NOTE_POP_MS = 160;

/** Outward drift in px, puff size and lift; the third one trails behind. */
const PUFFS = [
  { x: -24, dx: -20, width: 18, lift: 6 },
  { x: 24, dx: 17, width: 16, lift: 5 },
  { x: -36, dx: -30, width: 11, lift: 13 }
] as const;

interface Mark {
  shape: Phaser.GameObjects.Ellipse;
  age: number;
  seconds: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  alpha: number;
  fromScale: number;
  toScale: number;
}

/**
 * The runner's visible weight: dust when the hero lands, a ring under each air
 * jump, and the pop of a collected note. Purely decorative. It reads the loop's
 * snapshot and never writes back, and it draws nothing under reduced motion
 * except a plain fade for the note.
 */
export class RunnerFx {
  private readonly dust: Mark[];
  private readonly rings: Mark[];
  private nextDust = 0;
  private nextRing = 0;
  private lastLandingBurst = 0;
  private lastAirJumpCount = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly motes: LightMotes,
    palette: 'warm' | 'cool'
  ) {
    const dustColor = palette === 'cool' ? 0xdbe6f2 : 0xe8dcc0;

    this.dust = Array.from({ length: DUST_SHAPES }, () =>
      this.createMark(scene.add.ellipse(0, 0, 10, 6, dustColor, 1).setSmoothness(24).setStrokeStyle(2, 0x262330, 0.85))
    );
    this.rings = Array.from({ length: RING_SHAPES }, () =>
      this.createMark(scene.add.ellipse(0, 0, RING_WIDTH, RING_WIDTH * 0.3).setSmoothness(40).setStrokeStyle(2.8, 0xfff3cf, 1))
    );
  }

  /** Call after the hero block, so a mark is placed against this frame's hero. */
  update(deltaSeconds: number, snapshot: RunnerLoopSnapshot) {
    const landed = snapshot.landingBurst > this.lastLandingBurst + LANDING_EPSILON;
    const airJumped = snapshot.airJumpCount > this.lastAirJumpCount;
    const footY = snapshot.heroY + SUPPORT_OFFSET_Y;

    this.lastLandingBurst = snapshot.landingBurst;
    this.lastAirJumpCount = snapshot.airJumpCount;

    if (!prefersReducedMotion()) {
      if (landed) this.landingDust(footY, snapshot.landingBurst);
      if (airJumped) this.airRing(footY, snapshot.jumpsUsed >= runnerConfig.jump.maxJumps);
    }

    this.dust.forEach((mark) => this.advance(mark, deltaSeconds));
    this.rings.forEach((mark) => this.advance(mark, deltaSeconds));
  }

  /** Takes over a collected note's own drawing and lets it go upward. */
  popNote(art: Phaser.GameObjects.Container) {
    const reduced = prefersReducedMotion();
    const { x, y, scaleX } = art;

    art.setDepth(NOTE_POP_DEPTH);
    this.scene.tweens.add({
      targets: art,
      alpha: { value: 0, ease: 'Quad.easeIn' },
      ...(reduced ? {} : { y: y - 16, scaleX: scaleX * 1.4, scaleY: scaleX * 1.4 }),
      duration: NOTE_POP_MS,
      ease: 'Quad.easeOut',
      onComplete: () => art.destroy(true)
    });

    if (!reduced) {
      this.motes.emit(x, y, {
        count: 3,
        spread: 46,
        color: 0xffe5a0,
        accentColor: 0xfffbe8,
        durationMs: 380,
        depth: NOTE_POP_DEPTH + 0.01
      });
    }
  }

  private landingDust(footY: number, burst: number) {
    // A tall fall kicks up more than a hop, but even a hop leaves a mark.
    const strength = 0.7 + Math.min(1, burst) * 0.5;

    for (const puff of PUFFS) {
      const mark = this.dust[this.nextDust]!;

      this.nextDust = (this.nextDust + 1) % this.dust.length;
      mark.shape.setSize(puff.width, puff.width * 0.68);
      this.start(mark, {
        seconds: DUST_SECONDS,
        x: FOOT_X + puff.x,
        y: footY - 2,
        dx: puff.dx * strength,
        dy: -puff.lift * strength,
        alpha: 0.85,
        fromScale: 0.6 * strength,
        toScale: 1.5 * strength
      });
    }
  }

  private airRing(footY: number, isLast: boolean) {
    const mark = this.rings[this.nextRing]!;
    // The last jump leaves a visibly smaller ring: there is no other after it.
    const width = isLast ? LAST_RING_WIDTH : RING_WIDTH;

    this.nextRing = (this.nextRing + 1) % this.rings.length;
    mark.shape.setSize(width, width * 0.3);
    this.start(mark, {
      seconds: RING_SECONDS,
      x: FOOT_X,
      y: footY + 2,
      dx: -14,
      dy: 10,
      alpha: 0.9,
      fromScale: 0.6,
      toScale: 1.25
    });
  }

  private createMark(shape: Phaser.GameObjects.Ellipse): Mark {
    shape.setDepth(MARK_DEPTH).setVisible(false);
    return { shape, age: 0, seconds: 0, x: 0, y: 0, dx: 0, dy: 0, alpha: 0, fromScale: 1, toScale: 1 };
  }

  private start(mark: Mark, values: Omit<Mark, 'shape' | 'age'>) {
    Object.assign(mark, values, { age: 0 });
    this.place(mark);
    mark.shape.setVisible(true);
  }

  private advance(mark: Mark, deltaSeconds: number) {
    if (!mark.shape.visible) return;

    mark.age += deltaSeconds;

    if (mark.age >= mark.seconds) {
      mark.shape.setVisible(false);
      return;
    }

    this.place(mark);
  }

  private place(mark: Mark) {
    const t = mark.age / mark.seconds;
    const eased = 1 - (1 - t) * (1 - t);

    mark.shape
      .setPosition(mark.x + mark.dx * eased, mark.y + mark.dy * eased)
      .setScale(mark.fromScale + (mark.toScale - mark.fromScale) * eased)
      .setAlpha(mark.alpha * (1 - t * t));
  }
}
