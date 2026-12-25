import { ChomperEncounter, CHOMPER_RULES } from '@/game/systems/boss/ChomperEncounter';
import { createCueBot } from '../../chapters/chomper/bot';
import { songBeat } from '../../chapters/chomper/arenaSpace';
import type { ChapterId, NoteValue, Sounding } from '../../contracts';
import { FIXED_STEP } from '../../content/worldConfig';
import { createAutopilot } from '../../game/autopilot';
import { midiOf, soundingOf, valueOf } from '../../game/notation';
import { createRunModel } from '../../game/runModel';
import { createSongMemory } from '../../scores/songMemory';
import { songs } from '../../scores/songs';
import { midiToHz } from '../arrangement';
import { createChapterMusic } from '../chapterMusic';
import { PARTS, type Mix, type Part } from '../voices';

/**
 * Nobody here can listen, so the songs are rendered as fast as the machine can
 * and measured. Run by `measure.mjs` on the dev server; no part of the game
 * imports this folder, so it never reaches a player.
 */
export const RATE = 44100;
const PICTURES = 30;
/** The first beat is one bar in; the clock of the proof starts with the run. */
const TAIL_SECONDS = 4;

export interface Written extends Sounding {
  /** Seconds from the start of the sound file where it should begin. */
  from: number;
  value: NoteValue;
}
export interface Performance {
  seconds: number;
  /** Called once per fixed step, then once per picture. */
  step(): void;
  frame(time: number): void;
  lead: Written[];
  finaleAt: number;
}
type Music = ReturnType<typeof createChapterMusic>;

const lights = Array.from({ length: 73 }, (_, i) => [Math.sin(i), Math.cos(i), 0] as const);

/** The autopilot runs the song, or somebody who never jumps and trips on everything. */
const runOf = (id: ChapterId, music: Music, trips: boolean): Performance => {
  const score = songs[id];
  const memory = createSongMemory(score);
  const model = createRunModel({ score, lights });
  const pilot = createAutopilot();
  const lead: Written[] = [];
  let beats = 0;
  let time = 0;
  const secondsOf = (beat: number) => time + ((beat - beats) * 60) / score.bpm;
  let begun = false;
  const self: Performance = {
    seconds: Number.POSITIVE_INFINITY,
    lead,
    finaleAt: Number.POSITIVE_INFINITY,
    step() {
      if (!begun) {
        begun = true;
        model.begin();
        music.begin(model.course.start, memory);
      }
      time += FIXED_STEP;
      beats += (FIXED_STEP * (model.phase === 'finale' ? score.bpm : model.tempo)) / 60;
      if (!trips) pilot.steer(model);
      for (const event of model.step(FIXED_STEP)) {
        if (event.type === 'collect') {
          const { note } = event;
          const phrase = model.course.phrases[note.phrase].written;
          if (phrase) memory.caught(phrase, note.index);
          const sound = soundingOf(note, event.touch);
          if (!sound) continue;
          music.note({ ...sound, midi: note.midi }, event.inARow);
          lead.push({ ...sound, midi: note.midi, from: secondsOf(sound.beat), value: note.value });
        }
        if (event.type === 'hit') music.cue('stumble');
        if (event.type === 'shield-ready' || event.type === 'shielded') music.cue(event.type);
        if (event.type === 'phrase') music.phrase(event.phrase.index, event.phrase.start);
        if (event.type === 'passed' && event.phrase.written) memory.passed(event.phrase.written);
        if (event.type === 'finale') {
          const start = (Math.ceil(beats / score.meter) + 1) * score.meter;
          const ending = memory.ending();
          music.finale(start, ending);
          music.cue('found');
          self.finaleAt = secondsOf(start);
          const last = ending[ending.length - 1];
          self.seconds = secondsOf(start + last.beat + last.beats) + TAIL_SECONDS;
          for (const note of ending) {
            if (note.lead) lead.push({ ...note, beat: start + note.beat, from: secondsOf(start + note.beat), value: valueOf(note.beats) });
          }
        }
      }
    },
    frame(at) {
      music.frame({ time: at, beats, tempo: model.phase === 'finale' ? score.bpm : model.tempo, light: Number.isFinite(self.seconds) ? 1 : model.light });
    }
  };
  return self;
};

/** Chomper: the bot plays the rules of the encounter, then the four songs. */
const encounterOf = (music: Music): Performance => {
  const score = songs.chomper;
  const { M } = score.phrases;
  const memory = createSongMemory(score);
  const encounter = new ChomperEncounter();
  const bot = createCueBot();
  const lead: Written[] = [];
  let beats = 8;
  let time = 0;
  /** The rules count in whole steps, so the beat is read from them each time. */
  const secondsOf = (beat: number) => time + ((beat - beats) * 60) / score.bpm;
  const self: Performance = {
    seconds: Number.POSITIVE_INFINITY,
    lead,
    finaleAt: Number.POSITIVE_INFINITY,
    step() {
      const before = encounter.snapshot();
      if (before.phase === 'ready') {
        encounter.start();
        music.begin(8, memory);
      }
      time += FIXED_STEP;
      if (before.phase === 'won') {
        beats += (FIXED_STEP * score.bpm) / 60;
        return;
      }
      if (bot(encounter.snapshot())) encounter.jump();
      encounter.advance(FIXED_STEP);
      const now = encounter.snapshot();
      if (now.phase !== 'won') beats = 8 + songBeat(now);
      if (now.notes > before.notes) {
        const note = M.notes[now.notes - 1];
        memory.caught(M, now.notes - 1);
        const beat = Math.ceil(beats * 4) / 4;
        const midi = midiOf(score, note.step);
        music.note({ beat, beats: note.beats, midi }, now.notes);
        lead.push({ beat, beats: note.beats, midi, from: secondsOf(beat), value: note.value });
      }
      if (now.phase === 'won') {
        const start = Math.ceil(beats / 4 + 0.5) * 4;
        const ending = memory.ending();
        music.finale(start, ending);
        self.finaleAt = secondsOf(start);
        const last = ending[ending.length - 1];
        self.seconds = secondsOf(start + last.beat + last.beats) + TAIL_SECONDS;
        for (const note of ending) {
          lead.push({ ...note, beat: start + note.beat, from: secondsOf(start + note.beat), value: valueOf(note.beats) });
        }
      }
    },
    frame(at) {
      music.frame({ time: at, beats, tempo: score.bpm, light: encounter.snapshot().notes / CHOMPER_RULES.notesToWin });
    }
  };
  return self;
};

export interface RenderOptions {
  /** One part of the band alone, or everything but one. */
  only?: Part;
  without?: Part;
  /** Which band plays on the first planet: a, b or c. */
  variant?: string;
  /** Nobody jumps: every low hazard is a stumble. Only the levels mean something. */
  trips?: boolean;
  /** What a phone speaker keeps: nothing below 350 Hz. */
  phone?: boolean;
  /** Without the limiter at the way out, so that the parts keep their own shape. */
  straight?: boolean;
  /** Without rooms and echoes: what the hands do, to the sample. */
  dry?: boolean;
}

/** Leaves something out of the sound engine, for one render. */
const withoutSome = (context: BaseAudioContext, { straight, dry }: RenderOptions) => {
  const { createDelay } = context;
  if (straight) {
    context.createDynamicsCompressor = () => {
      const node = createDelay.call(context, 0.05);
      // As late as the limiter is, and nothing else.
      node.delayTime.value = 0.006;
      const knob = { value: 0 };
      return Object.assign(node, { threshold: knob, knee: knob, ratio: knob, attack: knob, release: knob }) as unknown as DynamicsCompressorNode;
    };
  }
  if (dry) {
    const nothing = () => {
      const node = context.createGain();
      node.gain.value = 0;
      return Object.assign(node, { delayTime: context.createGain().gain, buffer: null, normalize: false });
    };
    context.createDelay = nothing as unknown as BaseAudioContext['createDelay'];
    context.createConvolver = nothing as unknown as BaseAudioContext['createConvolver'];
  }
};

export const render = async (id: ChapterId, options: RenderOptions = {}) => {
  const { only, without, variant, trips = false, phone = false } = options;
  const mix: Mix = {};
  if (only) for (const part of PARTS) mix[part] = part === only ? 1 : 0;
  if (without) mix[without] = 0;
  const perform = (context: BaseAudioContext, to: AudioNode, atOnce: boolean) => {
    const music = createChapterMusic(songs[id], context, to, { mix, atOnce, ...(variant ? { variant } : {}) });
    return { music, song: id === 'chomper' ? encounterOf(music) : runOf(id, music, trips) };
  };
  // Once on paper, to know how long it lasts.
  const paper = new OfflineAudioContext(1, 1, RATE);
  const plan = perform(paper, paper.destination, false);
  while (!Number.isFinite(plan.song.seconds)) plan.song.step();
  plan.music.dispose();

  const context = new OfflineAudioContext(2, Math.ceil(plan.song.seconds * RATE), RATE);
  withoutSome(context, options);
  let out: AudioNode = context.destination;
  if (phone) {
    for (let i = 0; i < 2; i += 1) {
      const filter = context.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 350;
      filter.connect(out);
      out = filter;
    }
  }
  const { song } = perform(context, out, true);
  for (let picture = 0; picture < Math.floor(plan.song.seconds * PICTURES); picture += 1) {
    void context.suspend(picture / PICTURES).then(() => {
      if (picture) for (let step = 0; step < 60 / PICTURES; step += 1) song.step();
      song.frame(picture / PICTURES);
      void context.resume();
    });
  }
  const buffer = await context.startRendering();
  const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)];
  /** What one single speaker says. */
  const data = left.map((value, i) => (value + right[i]) / 2);
  return { left, right, data, lead: song.lead, finaleAt: song.finaleAt, seconds: plan.song.seconds };
};

export { PARTS };
const decibels = (value: number) => 20 * Math.log10(Math.max(1e-6, value));

/** Peak, samples at full scale, and the level while it sounds. */
export const levels = (data: Float32Array) => {
  let peak = 0;
  let clipped = 0;
  const window = Math.round(RATE * 0.05);
  const powers: number[] = [];
  for (let from = 0; from + window <= data.length; from += window) {
    let sum = 0;
    for (let i = from; i < from + window; i += 1) {
      const size = Math.abs(data[i]);
      if (size > peak) peak = size;
      if (size >= 1) clipped += 1;
      sum += size * size;
    }
    powers.push(sum / window);
  }
  const loud = Math.max(...powers);
  const heard = powers.filter((power) => power > loud * 1e-3);
  const mean = heard.reduce((sum, power) => sum + power, 0) / Math.max(1, heard.length);
  return { peak: decibels(peak), clipped, level: decibels(Math.sqrt(mean)), powers };
};

/** When each head begins and how long it is heard, read from the lead alone. */
export const timing = (data: Float32Array, lead: readonly Written[], bpm: number) =>
  lead.map(({ from, beats, midi, value }) => {
    const seconds = (beats * 60) / bpm;
    const at = (time: number) => Math.min(data.length - 1, Math.max(0, Math.round(time * RATE)));
    let top = 0;
    for (let i = at(from); i < at(from + 0.06); i += 1) top = Math.max(top, Math.abs(data[i]));
    let begin = at(from - 0.004);
    while (Math.abs(data[begin]) < top * 0.2 && begin < at(from + 0.1)) begin += 1;
    // Loudest sample of one wave, so that the zeros of the wave do not count.
    const wave = Math.ceil(RATE / midiToHz(midi));
    const size = (i: number) => {
      let most = 0;
      for (let k = i; k < i + wave && k < data.length; k += 1) most = Math.max(most, Math.abs(data[k]));
      return most;
    };
    const steady = size(at(from + seconds - 0.05));
    let end = at(from + seconds - 0.045);
    while (size(end) > steady * 0.2 && end < at(from + seconds + 0.08)) end += 8;
    return { value, late: begin / RATE - from, lasts: (end - begin) / RATE, seconds };
  });
