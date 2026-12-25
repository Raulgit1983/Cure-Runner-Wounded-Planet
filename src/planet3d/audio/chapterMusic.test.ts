import { describe, expect, it } from 'vitest';
import type { ChapterId, ChapterMusic, SongMemory } from '../contracts';
import { FIXED_STEP } from '../content/worldConfig';
import { createAutopilot } from '../game/autopilot';
import { midiOf, soundingOf } from '../game/notation';
import { createRunModel } from '../game/runModel';
import { createSongMemory } from '../scores/songMemory';
import { songs } from '../scores/songs';
import { midiToHz } from './arrangement';
import { createChapterMusic, ENGINE_DELAY } from './chapterMusic';
import { envelopeOf, FakeContext, type FakeNode } from './fakeContext';

const lights = Array.from({ length: 73 }, (_, i) => [Math.sin(i), Math.cos(i), 0] as const);

interface Expected {
  beat: number;
  beats: number;
  midi: number;
}
interface Performance {
  context: FakeContext;
  memory: SongMemory;
  /** Beat 0 of the clock is second 0; everything is asked for a constant moment earlier. */
  secondsOf(beat: number): number;
  start: number;
  taken: Expected[];
}

/** A whole song played by the autopilot at `fps`, with the ending after it. */
const perform = (id: ChapterId, fps = 60, jitter = 0, takes = true): Performance => {
  const score = songs[id];
  const context = new FakeContext();
  const music: ChapterMusic = createChapterMusic(score, context.asContext, context.out);
  const memory = createSongMemory(score);
  const model = createRunModel({ score, lights });
  const pilot = createAutopilot();
  const taken: Expected[] = [];
  let time = 0;
  let frames = 0;
  let finale = 0;
  const beatsAt = () => (time * score.bpm) / 60;
  music.frame({ time, beats: 0, tempo: score.bpm, light: 0 });
  model.begin();
  const { start } = model.course;
  music.begin(start, memory);
  while (!finale || beatsAt() < finale + 40) {
    time += FIXED_STEP;
    pilot.steer(model);
    for (const event of model.step(FIXED_STEP)) {
      if (event.type === 'collect' && takes) {
        const phrase = model.course.phrases[event.note.phrase].written;
        if (phrase) memory.caught(phrase, event.note.index);
        const sound = soundingOf(event.note, event.touch);
        if (sound) music.note({ ...sound, midi: event.note.midi }, event.inARow);
        if (sound) taken.push({ ...sound, midi: event.note.midi });
      }
      if (event.type === 'phrase') music.phrase(event.phrase.index, event.phrase.start);
      if (event.type === 'passed' && event.phrase.written) memory.passed(event.phrase.written);
      if (event.type === 'finale') {
        finale = (Math.ceil(beatsAt() / score.meter) + 1) * score.meter;
        music.finale(finale, memory.ending());
        for (const note of memory.ending()) if (note.lead) taken.push({ ...note, beat: finale + note.beat });
      }
    }
    if (time < (frames + 1) / fps) continue;
    frames += 1;
    // The audio clock moves in blocks and is read a little early or late.
    context.goTo(time + jitter * Math.sin(frames * 12.9898));
    music.frame({ time, beats: beatsAt(), tempo: score.bpm, light: model.light });
  }
  music.dispose();
  return { context, memory, secondsOf: (beat) => (beat * 60) / score.bpm - ENGINE_DELAY, start, taken };
};

/** Each instrument is told by its second partial (voices.ts). */
const isLead = (node: FakeNode) => node.wave !== null && Math.abs(node.wave[2] - 0.52) < 1e-6;
const isMemory = (node: FakeNode) => node.wave !== null && Math.abs(node.wave[2] - 0.4) < 1e-6;
const isBass = (node: FakeNode) => node.wave !== null && Math.abs(node.wave[2] - 0.8) < 1e-6;
const isHeart = (node: FakeNode) => node.frequency.moves[0]?.value === 137;
/** NaN for what is not a note: the slow wave of a vibrato, the bodies of the pad. */
const pitchOf = (node: FakeNode) => (node.frequency.moves[0]?.kind === 'set' ? node.frequency.moves[0].value : Number.NaN);

const runs = ['wounded-planet', 'moonlight-mountain', 'black-forest'] as const;

describe.each(runs)('the sound of %s', (id) => {
  const { context, taken, secondsOf, start } = perform(id);
  const lead = context.oscillators.filter(isLead);

  it('gives every head its own sound on its beat, for exactly its value', () => {
    expect(lead).toHaveLength(taken.length);
    lead
      .sort((a, b) => a.startsAt - b.startsAt)
      .forEach((node, index) => {
        const { beat, beats, midi } = taken[index];
        const from = secondsOf(beat);
        const to = secondsOf(beat + beats);
        expect(Math.abs(node.startsAt - from)).toBeLessThan(0.001);
        expect(pitchOf(node)).toBeCloseTo(midiToHz(midi), 6);
        const level = envelopeOf(node);
        const peak = level.read(from + 0.0061);
        // It sings until just before the end, and is gone when the next one starts.
        expect(level.read(to - Math.min(0.037, (to - from) * 0.13))).toBeGreaterThan(peak * 0.55);
        expect(level.read(to)).toBeLessThan(peak * 0.04);
      });
  });

  it('keeps tune and heart on one line', () => {
    const beats = context.oscillators.filter(isHeart).map((node) => node.startsAt);
    for (const { beat } of taken) {
      if (beat % 1) continue;
      const closest = Math.min(...beats.map((time) => Math.abs(time - secondsOf(beat))));
      expect(closest).toBeLessThan(0.001);
    }
  });

  it('leaves a rest to the heart', () => {
    const score = songs[id];
    const bar = score.meter * 2;
    score.form.forEach((name, entry) => {
      for (const rest of score.phrases[name]?.rests ?? []) {
        const from = secondsOf(start + entry * bar + rest);
        const to = secondsOf(start + entry * bar + rest + 1);
        for (const node of context.oscillators) {
          if (isHeart(node) || Number.isNaN(pitchOf(node))) continue;
          const begins = node.startsAt > from - 0.001 && node.startsAt < to - 0.001;
          // The heart has two halves; the other one is made for phones.
          if (begins) expect(pitchOf(node)).toBe(460);
          if ((isLead(node) || isMemory(node) || isBass(node)) && node.startsAt < from) {
            expect(envelopeOf(node).read(from + 0.005)).toBeLessThan(0.02);
          }
        }
      }
    });
  });

  it('lets go of every sound it made', () => {
    context.goTo(1e6);
    expect(context.oscillators.filter((node) => node.connected)).toHaveLength(0);
  });
});

describe('the clock of the song', () => {
  it('keeps the grid at 30 and 20 pictures a second, with a clock that trembles', () => {
    for (const [fps, jitter] of [[30, 0], [30, 0.008], [20, 0.008]] as const) {
      const { context, taken, secondsOf } = perform('black-forest', fps, jitter);
      const lead = context.oscillators.filter(isLead).sort((a, b) => a.startsAt - b.startsAt);
      expect(lead).toHaveLength(taken.length);
      const late = lead.map((node, index) => node.startsAt - secondsOf(taken[index].beat));
      // What an ear can tell is the distance between two sounds, not a constant delay.
      const middle = [...late].sort((a, b) => a - b)[late.length >> 1];
      for (const value of late) expect(Math.abs(value - middle)).toBeLessThan(0.006);
    }
  });

  it('asks earlier on a phone that speaks late, the tune and the heart alike', () => {
    const score = songs['wounded-planet'];
    const context = new FakeContext();
    context.outputLatency = 0.05;
    const music = createChapterMusic(score, context.asContext, context.out);
    context.goTo(1);
    music.frame({ time: 1, beats: 3.8, tempo: score.bpm, light: 0 });
    music.note({ beat: 4, beats: 1, midi: 60 }, 1);
    const due = 1 + (0.2 * 60) / score.bpm - 0.05 - ENGINE_DELAY;
    expect(context.oscillators.find(isLead)?.startsAt).toBeCloseTo(due, 6);
    expect(context.oscillators.find(isHeart)?.startsAt).toBeCloseTo(due, 6);
  });

  it('goes quiet in a pause and comes back on the same beat', () => {
    const score = songs['wounded-planet'];
    const context = new FakeContext();
    const music = createChapterMusic(score, context.asContext, context.out);
    music.frame({ time: 0, beats: 7.9, tempo: score.bpm, light: 0 });
    music.note({ beat: 8, beats: 4, midi: 60 }, 1);
    music.quiet();
    for (const node of context.oscillators) if (isLead(node)) expect(node.endsAt).toBeLessThan(0.2);
    context.goTo(20);
    music.frame({ time: 0, beats: 8.9, tempo: score.bpm, light: 0 });
    const beat = context.oscillators.filter(isHeart).map((node) => node.startsAt);
    expect(beat[beat.length - 1]).toBeCloseTo(20 + (0.1 * 60) / score.bpm - ENGINE_DELAY, 6);
    // What was left of the held note is sung to its written end.
    const lead = context.oscillators.filter(isLead);
    expect(lead).toHaveLength(2);
    const end = 20 + (3.1 * 60) / score.bpm - ENGINE_DELAY;
    expect(envelopeOf(lead[1]).read(end - 0.05)).toBeGreaterThan(0.1);
    expect(envelopeOf(lead[1]).read(end)).toBeLessThan(0.02);
  });

  it('turns no knob while nothing changes', () => {
    const { context } = perform('wounded-planet', 60, 0, false);
    // A run lasts some 7000 pictures; the light stays dark and the tempo even.
    const busiest = Math.max(...context.nodes.map((node) => Math.max(
      node.gain.moves.length, node.frequency.moves.length, node.delayTime.moves.length
    )));
    expect(busiest).toBeLessThan(300);
  });
});

describe('another lap', () => {
  const score = songs['wounded-planet'];
  /** A song under way, with a kept phrase about to sing. */
  const underWay = () => {
    const context = new FakeContext();
    const music = createChapterMusic(score, context.asContext, context.out);
    const memory = createSongMemory(score);
    score.phrases.A1.notes.forEach((_, index) => memory.caught(score.phrases.A1, index));
    const frame = (time: number, beats: number) => {
      context.goTo(time);
      music.frame({ time, beats, tempo: score.bpm, light: 0 });
    };
    music.begin(8, memory);
    frame(0, 40);
    music.phrase(4, 40.5);
    return { context, music, memory, frame };
  };
  const tunes = (context: FakeContext) => context.oscillators.filter((node) => isMemory(node) || isLead(node) || isBass(node));

  it('from the pause does not let the old song through', () => {
    const { context, music, memory, frame } = underWay();
    music.quiet();
    music.quiet();
    const before = tunes(context).length;
    frame(1, 40);
    frame(1.4, 40.7);
    expect(tunes(context)).toHaveLength(before);
    music.begin(48, memory);
    frame(5.3, 47.95);
    music.note({ beat: 48, beats: 1, midi: 60 }, 1);
    expect(context.oscillators.filter(isLead)).toHaveLength(1);
  });

  it('from the end neither, and a new song survives the clock going back', () => {
    const { context, music, memory, frame } = underWay();
    music.quiet();
    const before = tunes(context).length;
    frame(1, 20);
    frame(1.4, 20.7);
    expect(tunes(context)).toHaveLength(before);
    music.begin(16, memory);
    // The run sets the clock to where the ground stopped, a moment after.
    frame(1.5, 15.9);
    expect(tunes(context).length).toBe(before);
    music.phrase(0, 16);
    frame(1.52, 15.95);
    expect(tunes(context).length).toBeGreaterThan(before);
  });

  it('starts well whatever the clock said when the button was pressed', () => {
    // On fast screens a picture may still carry the clock of the entry screen.
    for (const old of [3, 8.4, 30]) {
      const context = new FakeContext();
      const music = createChapterMusic(score, context.asContext, context.out);
      const frame = (time: number, beats: number) => {
        context.goTo(time);
        music.frame({ time, beats, tempo: score.bpm, light: 0 });
      };
      const memory = createSongMemory(score);
      score.phrases.A1.notes.forEach((_, index) => memory.caught(score.phrases.A1, index));
      frame(0, old);
      music.begin(8, memory);
      frame(0.01, old + 0.02);
      frame(0.02, 7.9);
      music.phrase(0, 8);
      frame(0.03, 7.92);
      expect(tunes(context)).toHaveLength(1);
      expect(tunes(context)[0].startsAt).toBeCloseTo(0.03 + (0.08 * 60) / score.bpm - ENGINE_DELAY, 6);
    }
  });

  it('a pause alone keeps the song', () => {
    const { context, music, frame } = underWay();
    music.quiet();
    const before = tunes(context).length;
    frame(9, 40);
    frame(9.4, 40.7);
    expect(tunes(context).length).toBeGreaterThan(before);
  });
});

describe('the song that assembles itself', () => {
  it('sings the last whole phrase in an answer, and kept ones under their return', () => {
    const score = songs['wounded-planet'];
    const { context, secondsOf, start } = perform('wounded-planet');
    const memory = context.oscillators.filter(isMemory);
    const within = (entry: number) =>
      memory
        .filter(({ startsAt }) => startsAt > secondsOf(start + entry * 8) - 0.01 && startsAt < secondsOf(start + entry * 8 + 8) - 0.01)
        .sort((a, b) => a.startsAt - b.startsAt)
        .map((node) => Math.round(pitchOf(node)));
    const written = (id: string, shift: number) =>
      score.phrases[id].notes.map((note) => Math.round(midiToHz(midiOf(score, note.step) + shift)));
    expect(within(0)).toEqual([]);
    expect(within(4)).toEqual(written('A4', 0));
    // The third A is a variation of the first: the memory sings along an octave below.
    expect(within(10)).toEqual(written('a1', -12));
    expect(within(20)).toEqual(written('a4', -12));
  });

  it('brings the whole tune at the end to somebody who caught nothing', () => {
    const { context } = perform('wounded-planet', 60, 0, false);
    const score = songs['wounded-planet'];
    const total = score.theme.reduce((sum, id) => sum + score.phrases[id].notes.length, 0);
    expect(context.oscillators.filter(isLead)).toHaveLength(0);
    expect(context.oscillators.filter(isMemory)).toHaveLength(total);
  });

  it('sings the ending with everything he gave to it, an octave below', () => {
    const { context, memory, secondsOf, taken } = perform('moonlight-mountain');
    const ending = memory.ending();
    const [first] = taken.slice(-ending.length);
    const below = context.oscillators.filter((node) => isMemory(node) && node.startsAt > secondsOf(first.beat) - 0.01);
    expect(ending.every((note) => note.lead)).toBe(true);
    expect(below.map((node) => Math.round(pitchOf(node)))).toEqual(ending.map((note) => Math.round(midiToHz(note.midi - 12))));
  });

  it('lets him sing over Chomper\'s round', () => {
    const score = songs.chomper;
    const { M } = score.phrases;
    const context = new FakeContext();
    const music = createChapterMusic(score, context.asContext, context.out);
    const memory = createSongMemory(score);
    M.notes.slice(0, 5).forEach((_, index) => memory.caught(M, index));
    const frame = (beat: number) => {
      context.goTo((beat * 60) / score.bpm);
      music.frame({ time: (beat * 60) / score.bpm, beats: beat, tempo: score.bpm, light: 0 });
    };
    music.begin(8, memory);
    for (let beat = 7.9; beat < 11.5; beat += 0.05) frame(beat);
    music.note({ beat: 11.75, beats: 2, midi: 71 }, 6);
    for (let beat = 11.5; beat < 15.5; beat += 0.05) frame(beat);
    // The three heads of the first bar, and then only his own.
    expect(context.oscillators.filter(isMemory)).toHaveLength(3);
  });

  it('gives back what Chomper returned, at the start of each round', () => {
    const score = songs.chomper;
    const { M } = score.phrases;
    const context = new FakeContext();
    const music = createChapterMusic(score, context.asContext, context.out);
    const memory = createSongMemory(score);
    const seconds = (beat: number) => ((beat - 7.9) * 60) / score.bpm;
    let finale = 0;
    for (let beat = 7.9; beat < 80; beat += 0.05) {
      context.goTo(seconds(beat));
      music.frame({ time: seconds(beat), beats: beat, tempo: score.bpm, light: 0 });
      if (beat < 7.95) music.begin(8, memory);
      // One head comes back in every round, near its sixth beat.
      const round = Math.floor((beat - 8 - 5.99) / 8);
      if (round >= 0 && round < 6 && !memory.hasHead(M, round)) memory.caught(M, round);
      if (round === 5 && !finale) music.finale((finale = 60), memory.ending());
    }
    const heads = (from: number, to: number) =>
      context.oscillators.filter((node) => isMemory(node) && node.startsAt > seconds(from) - 0.01 && node.startsAt < seconds(to) - 0.01);
    expect([0, 1, 2, 3, 4, 5].map((round) => heads(8 + round * 8, 16 + round * 8).length)).toEqual([0, 1, 2, 3, 4, 5]);
    const ending = context.oscillators.filter((node) => isLead(node) && node.startsAt < seconds(79) - 0.01);
    expect(ending).toHaveLength(memory.ending().filter((note) => 60 + note.beat < 79).length);
  });
});
