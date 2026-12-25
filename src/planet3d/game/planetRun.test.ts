import { describe, expect, it } from 'vitest';
import { BEAT_ARC, FIXED_STEP } from '../content/worldConfig';
import { createPlanetLayout } from '../world/planetLayout';
import { createAutopilot } from './autopilot';
import { BODY_CENTRE, createCourse, hazardShape } from './course';
import { breathPhrases, movementPhrases, MOVEMENT_BPM, openingPhrases, PHRASE_BEATS } from './coursePatterns';
import { createJumper, doubleJump, heightAt, singleJump, traceJump } from './jumpPhysics';
import { createRunModel, HERO_HALF_WIDTH, NOTES_PER_LIGHT, type Direction, type RunEvent, type RunModel } from './runModel';

const layout = createPlanetLayout();
const lights: Direction[] = [];
for (const panel of layout.panels) lights[panel.light] = panel.centre;
for (const hub of layout.hubs) lights[hub.light] = hub.direction;

const LIMIT_SECONDS = 420;

const play = (seed: number, steer: (model: RunModel, time: number) => void, limit = LIMIT_SECONDS) => {
  const model = createRunModel({ lights, seed });
  const events: Array<RunEvent & { at: number }> = [];
  model.begin();
  let time = 0;
  while (model.phase !== 'finale' && time < limit) {
    steer(model, time);
    time += FIXED_STEP;
    for (const event of model.step(FIXED_STEP)) events.push({ ...event, at: time });
  }
  return { model, events, time };
};

const withAutopilot = (seed: number) => {
  const pilot = createAutopilot();
  return play(seed, (model) => pilot.steer(model));
};

/** Jumps when something is close; knows nothing about the plan. */
const simpleBot = () => {
  let held = 0;
  return (model: RunModel) => {
    held -= FIXED_STEP;
    if (held <= 0) model.release();
    const next = model.course.hazards.find((hazard) => hazard.beat > model.beats);
    if (!next || !model.jumper.grounded) return;
    const seconds = ((next.beat - model.beats) * 60) / model.tempo;
    if (seconds < 0.3) {
      model.press();
      held = 0.12;
    }
  };
};

const seeds = [1, 7, 42, 99, 1234, 5150, 777, 31];

describe('jump', () => {
  it('has the height and length of the 2D game', () => {
    // 113 px and 0.79 s with the button held, at 114 px per 1.6 units.
    const held = traceJump([0], 0.5);
    expect(held.apex).toBeCloseTo(1.57, 1);
    expect(held.air).toBeCloseTo(0.79, 1);
    expect(doubleJump.apex).toBeGreaterThan(singleJump.apex + 0.9);
  });

  it('is lower with a short tap, and still above every hazard', () => {
    const tap = traceJump([0], FIXED_STEP);
    expect(tap.apex).toBeLessThan(singleJump.apex);
    for (const shape of Object.values(hazardShape)) expect(tap.apex).toBeGreaterThan(shape.height + 0.2);
  });

  it('remembers a tap made just before landing', () => {
    const jumper = createJumper();
    const log: number[] = [];
    for (let i = 0; i < 200; i += 1) {
      // Three taps spend every jump; only the buffer can answer the fourth.
      if (i === 0 || i === 4 || i === 8) jumper.press();
      if (log.length === 3 && jumper.velocityY > 0 && jumper.height < 0.7) jumper.press();
      const { jumped } = jumper.step(FIXED_STEP);
      if (jumped) log.push(jumped);
    }
    expect(log.slice(0, 4)).toEqual([1, 2, 3, 1]);
  });
});

describe('course tables', () => {
  const groups = [[...openingPhrases], ...movementPhrases.map((group) => [...group]), [...breathPhrases]];

  it('keep hazards three beats apart, also across phrases', () => {
    for (const plan of groups.flat()) {
      const hazards = plan.jumps.filter((jump) => jump.hazard).map((jump) => jump.apex);
      for (let i = 1; i < hazards.length; i += 1) expect(hazards[i] - hazards[i - 1]).toBeGreaterThanOrEqual(3);
      for (const jump of plan.jumps) {
        expect(jump.apex).toBeGreaterThanOrEqual(2);
        expect(jump.apex).toBeLessThanOrEqual(PHRASE_BEATS - 2);
      }
    }
  });

  it('keep ground notes out of the way of every jump', () => {
    for (const plan of groups.flat()) {
      for (const beat of plan.ground) {
        for (const jump of plan.jumps) {
          expect(Math.abs(beat - jump.apex)).toBeGreaterThanOrEqual(jump.double ? 2 : 1);
        }
      }
    }
  });
});

describe('run', () => {
  it('is the same run for the same seed and taps', () => {
    const strip = (seed: number) =>
      withAutopilot(seed).events.map((event) => `${event.type}@${event.at.toFixed(4)}`);
    expect(strip(42)).toEqual(strip(42));
    expect(strip(42)).not.toEqual(strip(43));
  });

  it('meets its first hazard between five and nine seconds in', () => {
    const { events } = withAutopilot(7);
    const first = events.find((event) => event.type === 'cleared');
    expect(first?.at).toBeGreaterThan(5);
    expect(first?.at).toBeLessThan(9.5);
  });

  it('has nothing dangerous in the first three seconds', () => {
    for (const seed of seeds) {
      const model = createRunModel({ lights, seed });
      model.begin();
      const first = model.course.hazards[0]?.beat ?? Number.POSITIVE_INFINITY;
      const seconds = ((first - model.beats) * 60) / MOVEMENT_BPM[0];
      expect(seconds).toBeGreaterThan(3);
    }
  });

  it('gives every hazard a single jump with 1.3 seconds of warning', () => {
    for (let movement = 0; movement < 3; movement += 1) {
      for (const seed of seeds) {
        const course = createCourse(seed, 8);
        course.extend(8 + 8 * 24, movement, false);
        const perSecond = (MOVEMENT_BPM[movement] / 60) * BEAT_ARC;
        course.hazards.forEach((hazard, index) => {
          const before = course.hazards[index - 1];
          if (before) {
            expect(((hazard.beat - before.beat) * BEAT_ARC) / perSecond).toBeGreaterThanOrEqual(1.3);
          }
          const shape = hazardShape[hazard.kind];
          const reach = HERO_HALF_WIDTH + shape.halfWidth;
          // How late or early the tap may be and still clear it.
          for (const hold of [0.05, 0.17]) {
            const trace = traceJump([0], hold);
            let window = 0;
            for (let lead = 0; lead < 1.3; lead += FIXED_STEP) {
              let clean = true;
              for (let t = 0; t < 1.3 + 0.4; t += FIXED_STEP) {
                const ahead = perSecond * (lead - t);
                if (Math.abs(ahead) < reach && heightAt(trace, t) < shape.height) clean = false;
              }
              if (clean) window += FIXED_STEP;
            }
            expect(window).toBeGreaterThan(hold < 0.1 ? 0.12 : 0.22);
          }
        });
      }
    }
  });

  it('puts every note within reach of the plan', () => {
    for (const seed of seeds) {
      const { model, events } = withAutopilot(seed);
      expect(model.phase).toBe('finale');
      expect(events.filter((event) => event.type === 'hit')).toHaveLength(0);
      // Collected without a gap: the notes in a row are all the notes.
      expect(model.bestInARow).toBe(model.collected);
      expect(model.lit.size).toBe(lights.length);
      // The last movement asks for two notes per light.
      expect(model.collected).toBeGreaterThan(lights.length * 1.25);
      expect(model.collected).toBeLessThan(lights.length * NOTES_PER_LIGHT[2]);
    }
  });

  it('asks for a second tap only where a note is high', () => {
    const course = createCourse(5, 8);
    course.extend(8 + 8 * 40, 2, false);
    const reach = BODY_CENTRE + singleJump.apex;
    const high = course.notes.filter((note) => note.height > reach + 0.4);
    expect(high.length).toBeGreaterThan(0);
    for (const note of high) {
      expect(course.jumps.some((jump) => jump.double && Math.abs(jump.apexBeat - note.beat) <= 0.65)).toBe(true);
    }
  });

  it('lasts 75 to 92 seconds for someone who knows it, and the dawn is not the short one', () => {
    for (const seed of seeds) {
      const { events, time } = withAutopilot(seed);
      expect(time).toBeGreaterThan(75);
      expect(time).toBeLessThan(92);
      const [teal, dawn] = events.filter((event) => event.type === 'movement').map((event) => event.at);
      expect(teal).toBeLessThan(35);
      expect(time - dawn).toBeGreaterThan(20);
    }
  });

  it('can be finished by a simple player', () => {
    for (const seed of seeds) {
      const { model, time } = play(seed, simpleBot());
      expect(model.phase).toBe('finale');
      expect(time).toBeLessThan(200);
    }
  });

  it('ends even for someone who never jumps', () => {
    for (const seed of seeds) {
      const { model, events } = play(seed, () => undefined);
      expect(model.phase).toBe('finale');
      expect(model.hits).toBeGreaterThan(0);
      for (const event of events) if (event.type === 'hit') expect(event.dimmed.length).toBeLessThanOrEqual(2);
    }
  });

  it('sends Tiburoncín after two close hits, and he stops the next one', () => {
    const { events } = play(7, () => undefined);
    const kinds = events.filter((event) => ['hit', 'shield-ready', 'shielded'].includes(event.type));
    const ready = kinds.findIndex((event) => event.type === 'shield-ready');
    expect(ready).toBeGreaterThan(0);
    expect(kinds[ready + 1].type).toBe('shielded');
  });

  it('never lights the same panel twice without dimming it first', () => {
    const { events } = play(99, () => undefined);
    const on = new Set<number>();
    for (const event of events) {
      if (event.type === 'collect') {
        if (event.light < 0) continue;
        expect(on.has(event.light)).toBe(false);
        on.add(event.light);
      }
      if (event.type === 'hit') event.dimmed.forEach((light) => on.delete(light));
    }
    expect(on.size).toBe(lights.length);
  });
});
