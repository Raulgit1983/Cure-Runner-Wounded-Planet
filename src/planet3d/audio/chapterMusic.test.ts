import { describe, expect, it, vi } from 'vitest';
import type { ChapterId, ChapterMusic, SongMemory } from '../contracts';
import { FIXED_STEP } from '../content/worldConfig';
import { createAutopilot } from '../game/autopilot';
import { midiOf, soundingOf } from '../game/notation';
import { createRunModel } from '../game/runModel';
import { createSongMemory } from '../scores/songMemory';
import { songs } from '../scores/songs';
import { fourSongs } from '../scores/fourSongs';
import { pitchesOf } from './arrangement';
import { createChapterMusic, ENGINE_DELAY } from './chapterMusic';
import { FakeContext, loudness, type Asked } from './fakeContext';
import { runOf } from './proof/render';

// The real band plays; what it is asked for is written down beside it.
vi.mock('./voices', async (original) => {
  const { createVoices } = await original<typeof import('./voices')>();
  const { recordVoices } = await import('./fakeContext');
  return {
    createVoices: (context: BaseAudioContext, ...rest: [AudioNode]) =>
      recordVoices(createVoices(context, ...rest), context as unknown as FakeContext)
  };
});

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
const perform = (id: ChapterId, fps = 60, jitter = 0, takes = true, variant?: string): Performance => {
  const score = songs[id];
  const context = new FakeContext();
  const music: ChapterMusic = createChapterMusic(score, context.asContext, context.out, { variant });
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

const all = (context: FakeContext, ...roles: Array<Asked['role']>) => context.asked.filter(({ role }) => roles.includes(role));
const inOrder = (asked: Asked[]) => [...asked].sort((a, b) => a.at - b.at);
/** How loud a sound is at that time: its loudest source. */
const heard = ({ sources }: Asked, time: number) => Math.max(...sources.map((source) => loudness(source, time)));

/** Every band that plays a run: three of them want the first planet. */
const runs = [
  ['wounded-planet', 'a'], ['wounded-planet', 'b'], ['wounded-planet', 'c'], ['moonlight-mountain', ''], ['black-forest', '']
] as const;

describe.each(runs)('the sound of %s %s', (id, variant) => {
  const { context, taken, secondsOf, start } = perform(id, 60, 0, true, variant || undefined);

  it('gives every head its own sound on its beat, for exactly its value', () => {
    const lead = inOrder(all(context, 'lead'));
    expect(lead).toHaveLength(taken.length);
    lead.forEach((sound, index) => {
      const { beat, beats, midi } = taken[index];
      const from = secondsOf(beat);
      const to = secondsOf(beat + beats);
      expect(Math.abs(sound.at - from)).toBeLessThan(0.001);
      expect(sound.seconds).toBeCloseTo(to - from, 6);
      expect(sound.midi).toBe(midi);
      // And that is what the instruments do with it: they are there at once, fall
      // back to a plateau, keep it until just before the end, and are gone when
      // the next one starts.
      const starts = sound.sources.map(({ startsAt }) => startsAt);
      expect(Math.min(...starts.map((time) => Math.abs(time - from)))).toBeLessThan(0.001);
      // Only the breath of the player goes before the note.
      expect(Math.min(...starts)).toBeGreaterThan(from - 0.0065);
      expect(Math.max(...starts)).toBeLessThan(from + 0.001);
      const peak = Math.max(...[0.01, 0.02, 0.04, 0.06].map((after) => heard(sound, from + after)));
      const last = heard(sound, to - Math.min(0.045, (to - from) * 0.13));
      // The written end has to be heard: the last moment of a value is what a child counts.
      expect(last).toBeGreaterThan(peak * (variant ? 0.15 : 0.1));
      if (to - from > 0.9) {
        expect(heard(sound, from + 0.4)).toBeLessThan(peak * 0.7);
        expect(last).toBeGreaterThan(heard(sound, from + (to - from) * 0.7) * 0.8);
      }
      expect(heard(sound, to)).toBeLessThan(peak * 0.05);
    });
  });

  it('keeps tune and heart on one line', () => {
    const beats = all(context, 'heart').map(({ at }) => at);
    for (const { beat } of taken) {
      if (beat % 1) continue;
      const closest = Math.min(...beats.map((time) => Math.abs(time - secondsOf(beat))));
      expect(closest).toBeLessThan(0.001);
    }
  });

  it('tells the band where every answer begins and ends, and the heart goes on in all of them', () => {
    const score = songs[id];
    const length = score.meter * 2;
    const answers = score.form.flatMap((name, entry) => (name === 'R' ? [start + entry * length] : []));
    const told = all(context, 'answer');
    expect(told.map(({ kind }) => kind)).toEqual(answers.flatMap(() => ['sung', 'over']));
    told.forEach(({ at }, index) =>
      expect(at).toBeCloseTo(secondsOf(answers[index >> 1] + (index % 2 ? length : 0)), 3)
    );
    // It is told in time for the whole way there.
    const hearts = all(context, 'heart');
    for (const from of answers) {
      for (let beat = from; beat < from + length; beat += 1) {
        const [heart] = hearts.filter(({ at }) => Math.abs(at - secondsOf(beat)) < 0.001);
        // What a small speaker can say of it is not the low sweep.
        expect(heart.level).toBeGreaterThan(0);
        expect(Math.max(...heart.sources.slice(-1).map((source) => loudness(source, heart.at + 0.02)))).toBeGreaterThan(0.01);
      }
    }
  });

  it('leaves a rest to the heart', () => {
    const score = songs[id];
    const bar = score.meter * 2;
    score.form.forEach((name, entry) => {
      for (const rest of score.phrases[name]?.rests ?? []) {
        const from = secondsOf(start + entry * bar + rest);
        const to = secondsOf(start + entry * bar + rest + 1);
        const begin = context.asked.filter(({ role, at }) => role !== 'rest' && at > from - 0.001 && at < to - 0.001);
        expect(new Set(begin.map(({ role, kind }) => kind ?? role))).toEqual(new Set(['cut', 'heart']));
        for (const sound of all(context, 'lead', 'memory', 'bass', 'figure', 'bell')) {
          if (sound.at < from && sound.at > from - 4) expect(heard(sound, from + 0.005)).toBeLessThan(0.02);
        }
        // What rings in the room steps aside for as long as the silence lasts.
        const hushed = all(context, 'rest').filter(({ at, seconds = 0 }) => at < from + 0.001 && at + seconds > to - 0.001);
        expect(hushed).toHaveLength(1);
      }
    });
  });

  it('never strikes the band between the quick notes of the tune', () => {
    const quick = taken.filter(({ beats }) => beats === 0.25);
    for (const { beat } of quick) {
      if (beat % 1 === 0) continue;
      const near = context.asked.filter(({ role, at }) => role !== 'lead' && role !== 'memory' && Math.abs(at - secondsOf(beat)) < 0.001);
      expect(near).toEqual([]);
    }
    expect(quick.length > 0).toBe(id === 'black-forest');
  });

  it('grows one player at a time and has everybody before the end, whoever plays', () => {
    const { form, meter } = songs[id];
    const members = ['pad open', 'bass', 'figure', 'brush shake', 'brush knock', 'bell'];
    for (const heardBand of [context, perform(id, 30, 0, false).context]) {
      const first = new Map<string, number>();
      for (const { role, kind, at } of heardBand.asked) {
        const name = kind ? `${role} ${kind}` : role;
        if (!first.has(name)) first.set(name, Math.floor((at - secondsOf(start)) / (secondsOf(meter * 2) - secondsOf(0)) + 0.01));
      }
      const entries = members.map((name) => first.get(name));
      expect(entries[0]).toBe(0);
      expect(new Set(entries).size).toBe(members.length);
      for (const entry of entries) expect(entry).toBeLessThan(form.length * 0.75);
      // With nothing caught at all the song still has its ground after two phrases.
      expect(first.get('bass')).toBeLessThanOrEqual(2);
    }
  });

  it('breathes in before every part, and nowhere else', () => {
    const { form, meter } = songs[id];
    const swells = all(context, 'brush').filter(({ kind }) => kind === 'swell');
    const parts = form.flatMap((name, entry) => (form[entry - 1] === 'R' || (entry === 0 && name) ? [secondsOf(start + entry * meter * 2)] : []));
    // The last one belongs to the ending.
    expect(swells).toHaveLength(parts.length + 1);
    parts.forEach((at, index) => expect(swells[index].at).toBeCloseTo(at, 3));
  });

  it('asks for no note its tables could not have known', () => {
    const { shadow, alone, ...rest } = pitchesOf(songs[id]);
    const known = { ...rest, memory: [...shadow, ...alone] };
    for (const { role, midi } of all(context, 'lead', 'memory', 'bass', 'figure', 'bell')) {
      expect(known[role as keyof typeof known]).toContain(midi);
    }
  });

  it('lets go of every sound it made', () => {
    context.goTo(1e6);
    expect(context.sources.filter((node) => node.connected)).toHaveLength(0);
  });
});

describe('three bands for one planet', () => {
  it('play the same song: every note, every length, every silence', () => {
    const [a, b, c] = ['a', 'b', 'c'].map((variant) =>
      // Everything but who answers.
      perform('wounded-planet', 60, 0, true, variant).context.asked.map(({ sources: _, ...asked }) => asked)
    );
    expect(a.length).toBeGreaterThan(1000);
    expect(b).toEqual(a);
    expect(c).toEqual(a);
    // Tune, answers, chords, figure, bells and ending: C, D, E, G and A.
    const sounding = a.flatMap(({ midi, midis = [] }) => (midi === undefined ? midis : [midi]));
    expect(new Set(sounding.map((midi) => midi % 12))).toEqual(new Set([0, 2, 4, 7, 9]));
  }, 30000);
});

describe.each(['a', 'b', 'c'])('the planet as a child plays it, with band %s', (variant) => {
  // He misses a third, trips, and begins again in the middle of a phrase.
  const score = songs['wounded-planet'];
  const context = new FakeContext();
  const music = createChapterMusic(score, context.asContext, context.out, { variant });
  const song = runOf('wounded-planet', music, 'child');
  /** When the clock of the song passed every beat, slow moments and all. */
  const clock: Array<{ time: number; beats: number }> = [];
  for (let picture = 0; !(picture / 30 > song.seconds); picture += 1) {
    if (picture) for (let step = 0; step < 2; step += 1) song.step();
    context.goTo(picture / 30);
    song.frame(picture / 30);
    clock.push({ time: picture / 30, beats: song.beats ?? 0 });
  }
  music.dispose();
  /** A beat passes once in each run; he begins again only once and the beats go on from there. */
  const passes = (beat: number) => {
    const next = clock.findIndex(({ beats }) => beats >= beat);
    const [a, b] = [clock[next - 1], clock[next]];
    return a.time + ((b.time - a.time) * (beat - a.beats)) / (b.beats - a.beats) - ENGINE_DELAY;
  };
  const lead = inOrder(all(context, 'lead'));
  const { lead: taken, story, stretches } = song;

  it('has something of everything', () => {
    expect(story.laps).toBe(2);
    expect(story.stumbles).toBeGreaterThan(0);
    expect(story.caught).toBeLessThan(story.heads * 0.8);
    expect(clock.some(({ beats }, index) => index > 0 && beats - clock[index - 1].beats < score.bpm / 60 / 30 - 0.01)).toBe(true);
  });

  it('sounds what he caught and nothing else, each note until its written end and no longer', () => {
    expect(lead.map(({ midi }) => midi)).toEqual(taken.map(({ midi }) => midi));
    lead.forEach(({ at, seconds = 0, sources }, index) => {
      const { beat, beats } = taken[index];
      expect(Math.abs(at - passes(beat))).toBeLessThan(0.03);
      const end = passes(beat + beats);
      expect(at + seconds, `the note on beat ${beat}`).toBeLessThan(end + 0.02);
      // What he trips over while it sounds could not be known.
      expect(at + seconds).toBeGreaterThan(end - 0.3);
      for (const source of sources) expect(source.endsAt).toBeLessThan(at + seconds + 0.08);
    });
    // So where he missed one there is silence in the tune, or the end of the note before.
    const starts = taken.map(({ beat }) => beat);
    expect(new Set(starts).size).toBe(starts.length);
  });

  it('answers with one whole phrase he kept, or leaves the place open', () => {
    const answers = stretches.filter(({ answering }) => answering);
    expect(answers.length).toBeGreaterThan(1);
    expect(answers.some(({ open }) => !open)).toBe(true);
    const phrases = Object.values(score.phrases).map(({ notes }) => notes.map((one) => midiOf(score, one.step)).join(' '));
    const sung = all(context, 'memory').filter(({ level = 0 }) => level > 2.5);
    let count = 0;
    for (const { from, to, open } of answers) {
      const inside = inOrder(sung.filter(({ at }) => at > from - 0.1 && at < to - 0.1)).map(({ midi }) => midi);
      count += inside.length;
      if (open) expect(inside).toEqual([]);
      else expect(phrases).toContain(inside.join(' '));
    }
    expect(count).toBe(sung.length);
  });

  it('has every value that began in time gone when its phrase says silence, bass and pad too', () => {
    const slowest = 60 / score.bpm;
    for (const { seconds = 0 } of all(context, 'bass')) expect(seconds).toBeLessThan(4 * slowest + 1e-6);
    for (const { kind, seconds = 0 } of all(context, 'pad')) if (kind === 'chord') expect(seconds).toBeLessThan(8 * slowest + 1e-6);
  });
});

describe('a band that is ready', () => {
  it.each(['a', 'b', 'c'])('makes nothing in the middle of a run: %s', (variant) => {
    for (const id of ['wounded-planet', 'moonlight-mountain', 'black-forest', 'chomper'] as const) {
      if (id !== 'wounded-planet' && variant !== 'a') continue;
      const score = songs[id];
      const context = new FakeContext();
      const music = createChapterMusic(score, context.asContext, context.out, { variant, atOnce: true });
      const [tables, fixed] = [context.buffers.length, context.nodes.length];
      const memory = createSongMemory(score);
      for (const phrase of Object.values(score.phrases)) phrase.notes.forEach((_, index) => memory.caught(phrase, index));
      let beat = 7.9;
      const frame = (to: number, light: number) => {
        for (; beat < to; beat += 0.1) {
          context.goTo(((beat - 7.9) * 60) / score.bpm);
          music.frame({ time: ((beat - 7.9) * 60) / score.bpm, beats: beat, tempo: score.bpm, light });
        }
      };
      music.begin(8, memory);
      score.form.forEach((_, index) => {
        music.phrase(index, 8 + index * 2 * score.meter);
        frame(8 + (index + 1) * 2 * score.meter - 0.1, index / score.form.length);
      });
      for (const kind of ['stumble', 'shield-ready', 'shielded', 'found'] as const) music.cue(kind);
      const finale = Math.ceil(beat / 4 + 1) * 4;
      music.finale(finale, memory.ending());
      frame(finale + 48, 1);
      expect(all(context, 'lead', 'memory', 'bass', 'figure', 'bell', 'cue').length).toBeGreaterThan(60);
      expect(context.buffers.length).toBe(tables);
      // Whatever was built for a note has been taken apart; only the air of a world goes round.
      music.quiet();
      context.goTo(1e6);
      const loose = context.nodes.slice(fixed).filter((node) => context.sources.includes(node) && node.connected && !(node.loop && node.endsAt === Number.POSITIVE_INFINITY));
      expect(loose).toHaveLength(0);
      music.dispose();
      context.goTo(2e6);
      expect(context.nodes.filter(({ connected, to }) => connected && to.length)).toHaveLength(0);
    }
  });

  it('gets ready in small pieces while nobody plays, and stops if the world is left', () => {
    vi.useFakeTimers();
    try {
      const context = new FakeContext();
      const music = createChapterMusic(songs['wounded-planet'], context.asContext, context.out);
      const before = context.buffers.length;
      vi.advanceTimersByTime(3000);
      expect(context.buffers.length).toBeGreaterThan(before + 20);
      expect(vi.getTimerCount()).toBe(0);
      music.dispose();
      createChapterMusic(songs['wounded-planet'], context.asContext, context.out).dispose();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the clock of the song', () => {
  it('keeps the grid at 30 and 20 pictures a second, with a clock that trembles', () => {
    for (const [fps, jitter] of [[30, 0], [30, 0.008], [20, 0.008]] as const) {
      const { context, taken, secondsOf } = perform('black-forest', fps, jitter);
      const lead = inOrder(all(context, 'lead'));
      expect(lead).toHaveLength(taken.length);
      const late = lead.map((sound, index) => sound.at - secondsOf(taken[index].beat));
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
    expect(all(context, 'lead')[0].at).toBeCloseTo(due, 6);
    expect(all(context, 'heart')[0].at).toBeCloseTo(due, 6);
  });

  it('goes quiet in a pause and comes back on the same beat', () => {
    const score = songs['wounded-planet'];
    const context = new FakeContext();
    const music = createChapterMusic(score, context.asContext, context.out);
    music.frame({ time: 0, beats: 7.9, tempo: score.bpm, light: 0 });
    music.note({ beat: 8, beats: 4, midi: 60 }, 1);
    music.quiet();
    for (const { sources } of all(context, 'lead')) for (const node of sources) expect(node.endsAt).toBeLessThan(0.2);
    context.goTo(20);
    music.frame({ time: 0, beats: 8.9, tempo: score.bpm, light: 0 });
    const beat = all(context, 'heart').map(({ at }) => at);
    expect(beat[beat.length - 1]).toBeCloseTo(20 + (0.1 * 60) / score.bpm - ENGINE_DELAY, 6);
    // What was left of the held note is sung to its written end.
    const lead = all(context, 'lead');
    expect(lead).toHaveLength(2);
    const end = 20 + (3.1 * 60) / score.bpm - ENGINE_DELAY;
    expect(lead[1].at + (lead[1].seconds ?? 0)).toBeCloseTo(end, 2);
    expect(heard(lead[1], end)).toBeLessThan(heard(lead[1], end - 0.05) * 0.1);
  });

  it('opens the door again only when what it cut is gone, however soon he comes back', () => {
    const score = songs['moonlight-mountain'];
    const context = new FakeContext();
    const music = createChapterMusic(score, context.asContext, context.out);
    const [door] = context.nodes;
    music.frame({ time: 0, beats: 7.9, tempo: score.bpm, light: 0 });
    music.note({ beat: 8, beats: 6, midi: 65 }, 1);
    const frame = (time: number) => {
      context.goTo(time);
      music.frame({ time, beats: 7.9 + (time * score.bpm) / 60, tempo: score.bpm, light: 0 });
    };
    frame(1);
    const cut = context.sources.filter(({ startsAt, endsAt }) => startsAt < 1 && endsAt > 1.3);
    music.quiet();
    for (const back of [1.02, 1.05, 1.1]) frame(back);
    const last = Math.max(...cut.map(({ endsAt }) => endsAt).filter(Number.isFinite));
    expect(last).toBeCloseTo(1.18, 6);
    for (let time = last - 0.05; time < last + 0.009; time += 0.003) expect(door.gain.read(time)).toBeLessThan(0.02);
    expect(door.gain.read(last + 0.4)).toBeGreaterThan(0.95);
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
  const tunes = (context: FakeContext) => all(context, 'memory', 'lead');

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
    expect(all(context, 'lead')).toHaveLength(1);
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
      expect(tunes(context)[0].at).toBeCloseTo(0.03 + (0.08 * 60) / score.bpm - ENGINE_DELAY, 6);
    }
  });

  it('has its whole band when the first sound comes late, whatever the beat', () => {
    // A phone that comes back from a call: the run has gone on without a sound.
    for (const late of [0.5, 1, 1.4, 3, 9.7, 21]) {
      const context = new FakeContext();
      const music = createChapterMusic(score, context.asContext, context.out);
      music.begin(8, createSongMemory(score));
      for (let picture = 0; picture < 60; picture += 1) {
        const time = 5 + picture / 30;
        context.goTo(time);
        music.frame({ time, beats: 8 + late + ((time - 5) * score.bpm) / 60, tempo: score.bpm, light: 0.4 });
      }
      expect(all(context, 'pad').length, `${late} beats late`).toBeGreaterThan(0);
      // And whoever had come in by then is there too.
      if (late > 8) expect(all(context, 'bass').length, `${late} beats late`).toBeGreaterThan(0);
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
    const memory = inOrder(all(context, 'memory'));
    const within = (entry: number) =>
      memory
        .filter(({ at }) => at > secondsOf(start + entry * 8) - 0.01 && at < secondsOf(start + entry * 8 + 8) - 0.01)
        .map(({ midi }) => midi);
    const written = (id: string, shift: number) => score.phrases[id].notes.map((note) => midiOf(score, note.step) + shift);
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
    expect(all(context, 'lead')).toHaveLength(0);
    expect(all(context, 'memory')).toHaveLength(total);
  });

  it('sings the ending with everything he gave to it, an octave below', () => {
    const { context, memory, secondsOf, taken } = perform('moonlight-mountain');
    const ending = memory.ending();
    const [first] = taken.slice(-ending.length);
    const below = inOrder(all(context, 'memory')).filter(({ at }) => at > secondsOf(first.beat) - 0.01);
    expect(ending.every((note) => note.lead)).toBe(true);
    expect(below.map(({ midi }) => midi)).toEqual(ending.map(({ midi }) => midi - 12));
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
    expect(all(context, 'memory')).toHaveLength(3);
  });

  it('gives back what Chomper returned, at the start of each round', () => {
    const score = songs.chomper;
    const { M } = score.phrases;
    const context = new FakeContext();
    const music = createChapterMusic(score, context.asContext, context.out);
    const memory = createSongMemory(score);
    const seconds = (beat: number) => ((beat - 7.9) * 60) / score.bpm;
    let finale = 0;
    for (let beat = 7.9; beat < 102; beat += 0.05) {
      context.goTo(seconds(beat));
      music.frame({ time: seconds(beat), beats: beat, tempo: score.bpm, light: 0 });
      if (beat < 7.95) music.begin(8, memory);
      // One head comes back in every round, near its sixth beat.
      const round = Math.floor((beat - 8 - 5.99) / 8);
      if (round >= 0 && round < 6 && !memory.hasHead(M, round)) memory.caught(M, round);
      if (round === 5 && !finale) music.finale((finale = 60), memory.ending());
    }
    const heads = (from: number, to: number) =>
      all(context, 'memory').filter(({ at }) => at > seconds(from) - 0.01 && at < seconds(to) - 0.01);
    expect([0, 1, 2, 3, 4, 5].map((round) => heads(8 + round * 8, 16 + round * 8).length)).toEqual([0, 1, 2, 3, 4, 5]);
    const ending = inOrder(all(context, 'lead')).map(({ midi }) => midi);
    expect(ending).toEqual(memory.ending().map(({ midi }) => midi));
    // Each world's own instruments, from its first note on.
    const worlds = all(context, 'palette');
    expect(worlds.map(({ kind }) => kind)).toEqual(fourSongs.map(({ score: { chapter } }) => chapter));
    worlds.forEach(({ at }, index) => {
      const from = seconds(60 + fourSongs[index].from);
      expect(at).toBeLessThan(from);
      expect(at).toBeGreaterThan(from - 0.2);
    });
    // By event and never by the clock: what is asked for ahead belongs to whoever has the note.
    expect(fourSongs.map(({ from }) => from)).toEqual([0, 8, 14, 22, 30]);
    let world = -1;
    for (const { role, at } of context.asked) {
      if (role === 'palette') world += 1;
      if (world < 0 || !['lead', 'memory', 'bass', 'figure', 'bell', 'heart', 'pad'].includes(role)) continue;
      expect(at).toBeGreaterThan(seconds(60 + fourSongs[world].from) - 0.02);
      if (world < 4) expect(at).toBeLessThan(seconds(60 + fourSongs[world + 1].from) + 0.001);
    }
  });
});
