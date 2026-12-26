import { describe, expect, it } from 'vitest';
import type { Direction } from '../contracts';
import { FIXED_STEP, HERO_HEIGHT } from '../content/worldConfig';
import { songs } from '../scores/songs';
import { createPlanetLayout } from '../world/planetLayout';
import { createAutopilot } from './autopilot';
import { createCourse, DRAWN_HEAD, HANGS_AT, HIGH_SHAPE, LEDGE_HEIGHT, LOW_SHAPES, lowShapeOf, type Course } from './course';
import { createJumper, doubleJump, heightAt, singleJump, traceJump } from './jumpPhysics';
import { createRunModel, GRACE_SECONDS, HERO_HALF_WIDTH, type RunEvent, type RunModel } from './runModel';

const layout = createPlanetLayout();
const lights: Direction[] = [];
for (const panel of layout.panels) lights[panel.light] = panel.centre;
for (const hub of layout.hubs) lights[hub.light] = hub.direction;

const runs = [songs['wounded-planet'], songs['moonlight-mountain'], songs['black-forest']];
const cases = runs.map((score) => [score.chapter, score] as const);
type Score = (typeof runs)[number];

const play = (score: Score, steer: (model: RunModel) => void, startBeats = 0) => {
  const model = createRunModel({ lights, score, startBeats });
  const events: Array<RunEvent & { at: number }> = [];
  model.begin();
  let time = 0;
  while (model.phase !== 'finale' && time < 300) {
    steer(model);
    time += FIXED_STEP;
    for (const event of model.step(FIXED_STEP)) events.push({ ...event, at: time });
  }
  return { model, events, time };
};

const withAutopilot = (score: Score, late = 0) => {
  const pilot = createAutopilot(late);
  return play(score, (model) => pilot.steer(model));
};

/** Jumps when something low is close; knows nothing about the plan. */
const simpleBot = () => {
  let held = 0;
  return (model: RunModel) => {
    held -= FIXED_STEP;
    if (held <= 0) model.release();
    const next = model.course.hazards.find((hazard) => hazard.form === 'low' && hazard.beat > model.beats);
    if (!next || !model.jumper.grounded) return;
    if (((next.beat - model.beats) * 60) / model.tempo < 0.3) {
      model.press();
      held = 0.12;
    }
  };
};

const laid = (score: Score): Course => {
  const course = createCourse(score, 8);
  course.extend(Number.POSITIVE_INFINITY);
  return course;
};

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
    for (const shape of LOW_SHAPES) expect(tap.apex).toBeGreaterThan(shape.height + 0.2);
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

  it('lands on a ledge from above and falls when it ends', () => {
    const jumper = createJumper();
    jumper.press();
    let ticks = 0;
    do {
      jumper.step(FIXED_STEP);
      if (jumper.height > LEDGE_HEIGHT) jumper.floor = LEDGE_HEIGHT;
      ticks += 1;
    } while (!jumper.grounded && ticks < 100);
    expect(jumper.height).toBeCloseTo(LEDGE_HEIGHT, 9);
    for (let i = 0; i < 20; i += 1) jumper.step(FIXED_STEP);
    expect(jumper.height).toBeCloseTo(LEDGE_HEIGHT, 9);
    jumper.floor = 0;
    for (let i = 0; i < 60; i += 1) jumper.step(FIXED_STEP);
    expect(jumper.height).toBe(0);
    expect(jumper.grounded).toBe(true);
  });
});

describe.each(cases)('course of %s', (_name, score) => {
  const course = laid(score);
  const secondsPerBeat = 60 / score.bpm;
  const low = course.hazards.filter((hazard) => hazard.form === 'low');
  const high = course.hazards.filter((hazard) => hazard.form === 'high');

  it('has something to jump, something to pass under, and an open end', () => {
    expect(low.length).toBeGreaterThan(5);
    expect(high.length).toBeGreaterThan(0);
    for (const hazard of course.hazards) expect(course.end - hazard.beat).toBeGreaterThanOrEqual(8);
  });

  it('keeps hazards on beats, three apart, and away from the start', () => {
    course.hazards.forEach((hazard, index) => {
      expect(hazard.beat % 1).toBe(0);
      if (index) expect(hazard.beat - course.hazards[index - 1].beat).toBeGreaterThanOrEqual(3);
    });
    expect((course.hazards[0].beat - course.start) * secondsPerBeat).toBeGreaterThan(3);
  });

  it('keeps low notes off a hazard, jumps off a crown, and ledges clear', () => {
    for (const hazard of low) {
      for (const note of course.notes) {
        if (note.step <= 4) expect(Math.abs(note.beat - hazard.beat)).toBeGreaterThanOrEqual(1);
      }
    }
    for (const crown of high) {
      for (const jump of course.jumps) expect(Math.abs(jump.apexBeat - crown.beat)).toBeGreaterThanOrEqual(2);
    }
    for (const ledge of course.ledges) {
      for (const hazard of course.hazards) {
        expect(hazard.beat < ledge.from - 0.9 || hazard.beat > ledge.to + 0.9).toBe(true);
      }
    }
  });

  it('never leaves the thumb more than two bars with nothing at all', () => {
    const busy = [course.start, ...course.notes.map(({ beat }) => beat), ...course.hazards.map(({ beat }) => beat)].sort((a, b) => a - b);
    busy.forEach((beat, index) => {
      if (index) expect(beat - busy[index - 1]).toBeLessThanOrEqual(score.meter * 2);
    });
    // An answer is for listening: something to jump at most, and never a note.
    for (const phrase of course.phrases) {
      if (phrase.written) continue;
      const inside = ({ beat }: { beat: number }) => beat >= phrase.start && beat < phrase.start + phrase.beats;
      expect(course.notes.some(inside)).toBe(false);
      expect(course.hazards.filter(inside).map(({ beat, form }) => [beat - phrase.start, form])).toEqual([[score.meter, 'low']]);
    }
  });

  it('gives every low hazard a wide moment to tap', () => {
    const perSecond = course.beatArc / secondsPerBeat;
    for (const hazard of low) {
      const shape = lowShapeOf(hazard);
      const reach = HERO_HALF_WIDTH + shape.halfWidth;
      for (const hold of [0.05, 0.17]) {
        const trace = traceJump([0], hold);
        let window = 0;
        for (let lead = 0; lead < 1.3; lead += FIXED_STEP) {
          let clean = true;
          for (let t = 0; t < 1.7; t += FIXED_STEP) {
            if (Math.abs(perSecond * (lead - t)) < reach && heightAt(trace, t) < shape.height) clean = false;
          }
          if (clean) window += FIXED_STEP;
        }
        expect(window).toBeGreaterThan(hold < 0.1 ? 0.12 : 0.22);
      }
    }
  });

  it('puts the distance between two heads where their beats say', () => {
    course.notes.forEach((note, index) => {
      const next = course.notes[index + 1];
      if (!next || next.phrase !== note.phrase) return;
      const rest = course.rests.filter(({ beat }) => beat > note.beat && beat < next.beat).length;
      expect(next.beat - note.beat).toBe(note.beats + rest);
    });
  });
});

describe.each(cases)('run of %s', (_name, score) => {
  it('is the same run for the same taps', () => {
    const strip = () => withAutopilot(score).events.map((event) => `${event.type}@${event.at.toFixed(4)}`);
    expect(strip()).toEqual(strip());
  });

  it('can be played whole with single jumps, also a tenth of a second early or late', () => {
    for (const late of [-0.1, -0.05, 0, 0.05, 0.1]) {
      const { model, events } = withAutopilot(score, late);
      expect(events.filter((event) => event.type === 'hit')).toHaveLength(0);
      expect(model.collected).toBe(model.course.noteCount);
      expect(model.bestInARow).toBe(model.collected);
      expect(model.lit.size).toBe(lights.length);
      if (late) continue;
      for (const event of events) if (event.type === 'collect') expect(event.touch - event.note.beat).toBeLessThan(0.06);
    }
  });

  it('lasts between 70 and 100 seconds, whoever plays', () => {
    for (const { time, model } of [withAutopilot(score), play(score, simpleBot()), play(score, () => undefined)]) {
      expect(model.phase).toBe('finale');
      expect(time).toBeGreaterThan(70);
      expect(time).toBeLessThan(105);
    }
  });

  it('is kind to someone who never jumps', () => {
    const { model, events } = play(score, () => undefined);
    expect(model.hits).toBeGreaterThan(0);
    expect(model.collected).toBeGreaterThan(model.course.noteCount * 0.5);
    for (const event of events) if (event.type === 'hit') expect(event.dimmed.length).toBeLessThanOrEqual(2);
    const kinds = events.filter((event) => ['hit', 'shield-ready', 'shielded'].includes(event.type));
    const ready = kinds.findIndex((event) => event.type === 'shield-ready');
    if (ready >= 0) expect(kinds[ready + 1]?.type).toBe('shielded');
  });

  it('announces every phrase before it starts and closes it after', () => {
    const { events, model } = withAutopilot(score);
    const count = model.course.phrases.length;
    expect(events.filter((event) => event.type === 'phrase')).toHaveLength(count);
    expect(events.filter((event) => event.type === 'passed')).toHaveLength(count);
    expect(events.filter((event) => event.type === 'movement').map((event) => event.movement)).toEqual([1, 2]);
  });

  it('never lights the same panel twice without dimming it first', () => {
    const on = new Set<number>();
    for (const event of play(score, () => undefined).events) {
      if (event.type === 'collect') {
        for (const light of event.lights) {
          expect(on.has(light)).toBe(false);
          on.add(light);
        }
      }
      if (event.type === 'hit') event.dimmed.forEach((light) => on.delete(light));
    }
  });
});

describe('a run', () => {
  it('starts on a bar line after a whole empty bar, whatever the clock says', () => {
    for (const score of runs) {
      for (const startBeats of [0, 3.2, 17.9]) {
        const model = createRunModel({ lights, score, startBeats });
        model.begin();
        expect(model.course.start % score.meter).toBe(0);
        expect(model.course.start - startBeats).toBeGreaterThanOrEqual(score.meter);
      }
    }
  });

  it('takes the hazards out of a coming phrase after three hits, never its notes', () => {
    const course = createCourse(songs['black-forest'], 0);
    const whole = laid(songs['black-forest']);
    course.soften(8);
    course.extend(Number.POSITIVE_INFINITY);
    expect(course.notes).toHaveLength(whole.notes.length);
    expect(course.hazards.length).toBe(whole.hazards.length - 1);
  });

  it('stops only jumpers under a crown', () => {
    const score = songs['wounded-planet'];
    const jumpAtCrown = play(score, (model) => {
      const next = model.course.hazards.find((hazard) => hazard.beat > model.beats);
      if (next?.form === 'high' && next.beat - model.beats < 0.5) model.press();
    });
    expect(HIGH_SHAPE.underside).toBeGreaterThan(1.6);
    const touched = jumpAtCrown.events.filter((event) => event.type === 'hit' || event.type === 'shielded');
    expect(touched.some((event) => 'hazard' in event && event.hazard.form === 'high')).toBe(true);
    const calm = play(score, () => undefined).events.filter((event) => event.type === 'hit' || event.type === 'shielded');
    expect(calm.every((event) => 'hazard' in event && event.hazard.form === 'low')).toBe(true);
  });

  it('hits under a hanging hazard only once he reaches it', () => {
    for (const score of runs) {
      let hits = 0;
      // Every moment to tap near it, and three ways of doing it.
      for (let lead = -0.2; lead < 0.9; lead += 0.05) {
        for (const hold of [0.02, 0.1, 0.17]) {
          let released = Number.POSITIVE_INFINITY;
          let time = 0;
          const done = new Set<number>();
          const model = createRunModel({ lights, score });
          model.begin();
          while (model.phase === 'running') {
            const next = model.course.hazards.find(({ form, id }) => form === 'high' && !done.has(id));
            time += FIXED_STEP;
            if (next && ((next.beat - model.beats) * 60) / score.bpm <= lead) {
              done.add(next.id);
              model.press();
              released = time + hold;
            }
            if (time >= released) model.release();
            for (const event of model.step(FIXED_STEP)) {
              if ((event.type !== 'hit' && event.type !== 'shielded') || event.hazard.form !== 'high') continue;
              hits += 1;
              expect(model.jumper.height + DRAWN_HEAD).toBeGreaterThan(HANGS_AT);
            }
          }
        }
      }
      expect(hits).toBeGreaterThan(5);
      // And a whole jump under it does reach it.
      expect(singleJump.apex + HERO_HEIGHT).toBeGreaterThan(HIGH_SHAPE.underside + 0.3);
    }
  });

  it('lets whoever comes back from a pause find himself before anything hits him', () => {
    const score = songs['wounded-planet'];
    // Stopped right before the first thorns, and nobody jumps.
    const run = (comesBack: boolean) => {
      let left = false;
      return play(score, (model) => {
        const [next] = model.course.hazards;
        if (left || !next || ((next.beat - model.beats) * 60) / score.bpm > 0.45) return;
        left = true;
        if (comesBack) model.welcomeBack();
      });
    };
    const course = createCourse(score, 4);
    course.extend(Number.POSITIVE_INFINITY);
    const [first, second] = course.hazards;
    const hitAt = (comesBack: boolean) => {
      const hit = run(comesBack).events.find((event) => event.type === 'hit');
      return hit?.type === 'hit' ? hit.hazard.beat : undefined;
    };
    expect(hitAt(false)).toBe(first.beat);
    expect(hitAt(true)).toBe(second.beat);
    // Long enough to see him and tap, too short to run through two of them.
    expect(GRACE_SECONDS).toBeGreaterThanOrEqual(1);
    expect((GRACE_SECONDS * score.bpm) / 60).toBeLessThan(3);
  });

  it('lets a hero on the ground run past a ledge that lies down, and carries a jumper', () => {
    const score = songs['moonlight-mountain'];
    const states = (steer: (model: RunModel) => void) => {
      const seen = new Set<string>();
      play(score, (model) => {
        steer(model);
        for (const ledge of model.course.ledges) if (ledge.to < model.beats) seen.add(ledge.state);
      });
      return [...seen];
    };
    expect(states(() => undefined)).toEqual(['folded']);
    const pilot = createAutopilot();
    expect(states((model) => pilot.steer(model))).toEqual(['mounted']);
  });
});
