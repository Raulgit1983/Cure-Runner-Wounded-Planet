import { ChomperEncounter, CHOMPER_RULES } from '@/game/systems/boss/ChomperEncounter';
import { createCueBot } from '../../chapters/chomper/bot';
import { noteBeat, songBeat, songStart } from '../../chapters/chomper/arenaSpace';
import type { ChapterId, NoteValue, SongMemory, Sounding, WrittenPhrase } from '../../contracts';
import { FIXED_STEP } from '../../content/worldConfig';
import { createAutopilot } from '../../game/autopilot';
import { midiOf, phraseBeats, soundingOf, valueOf } from '../../game/notation';
import { createRunModel } from '../../game/runModel';
import { stretchOf } from '../../run/ending';
import { endingOf } from '../../scores/fourSongs';
import { createSongMemory } from '../../scores/songMemory';
import { songs } from '../../scores/songs';
import { midiToHz } from '../arrangement';
import { createChapterMusic } from '../chapterMusic';
import { seeded } from '../instruments/seeded';
import { PARTS, type Mix, type Part } from '../voices';

/**
 * Nobody here can listen, so the songs are rendered as fast as the machine can
 * and measured. Run by `measure.mjs` on the dev server; no part of the game
 * imports this folder, so it never reaches a player.
 */
export const RATE = 44100;
const PICTURES = 30;
/** The first beat is one bar in; the clock of the proof starts with the run. */
/** Beats after the last note: the heart goes on, and its last beat is not cut while it still rings. */
const TAIL_BEATS = 7.9;

export interface Written extends Sounding {
  /** Seconds from the start of the sound file where it should begin. */
  from: number;
  value: NoteValue;
}
/** Two bars of the song, or of its ending. */
export interface Stretch {
  name: string;
  from: number;
  to: number;
  /** The world answers; and with something the player had given it. */
  answering: boolean;
  open: boolean;
}
export interface Performance {
  seconds: number;
  /** Called once per fixed step, then once per picture. */
  step(): void;
  frame(time: number): void;
  lead: Written[];
  /** What the world sings alone, in its answers. */
  memory: Written[];
  stretches: Stretch[];
  finaleAt: number;
  /** Where the clock of the song is: a stumble slows it down for a moment. */
  readonly beats?: number;
  /** What happened to whoever was playing; of jumps and hits, when. */
  story: { heads: number; caught: number; stumbles: number; shields: number; laps: number; jumps: number[]; hits: number[] };
}
type Music = ReturnType<typeof createChapterMusic>;

const lights = Array.from({ length: 73 }, (_, i) => [Math.sin(i), Math.cos(i), 0] as const);

/** `perfect` misses nothing; `trips` never jumps; `child` plays as somebody of flesh and blood does. */
export type Player = 'perfect' | 'trips' | 'child';
/** A child plays with care for some beats, and then for some beats only jumps because it is fun. */
const ATTENTIVE = [4, 12] as const;
const FOR_FUN = [6, 12] as const;
/** Seconds between two of those jumps. */
const HOPS = [0.15, 0.45] as const;
/** One child among many: he misses a third, stumbles, and is given a shield that he needs. */
const CHILD = 1338311;
/** He begins again in the middle of this phrase, on this beat of it. */
const STARTS_OVER = { entry: 6, beat: 3.3 };
/** The game takes this long to be ready for a new lap. */
const RETURNING = 0.4;

export const runOf = (id: ChapterId, music: Music, player: Player, seed = CHILD): Performance => {
  const score = songs[id];
  let memory = createSongMemory(score);
  let model = createRunModel({ score, lights });
  let pilot = createAutopilot();
  const chance = seeded(seed);
  const between = ([least, most]: readonly [number, number]) => least + ((most - least) * (1 + chance())) / 2;
  let careful = Number.NEGATIVE_INFINITY;
  let careless = 0;
  let hops = 0;
  let lead: Written[] = [];
  let sung: Written[] = [];
  let stretches: Stretch[] = [];
  const story = { heads: 0, caught: 0, stumbles: 0, shields: 0, laps: 1, jumps: [] as number[], hits: [] as number[] };
  let beats = 0;
  let time = 0;
  const secondsOf = (beat: number) => time + ((beat - beats) * 60) / score.bpm;
  let begun = false;
  let waits = 0;
  /** He meets what he was looking for on the last note: from there on the clock no longer follows his feet. */
  let meet = Number.POSITIVE_INFINITY;
  let met = false;
  const tempo = () => (met ? score.bpm : model.tempo);
  const begin = () => {
    begun = true;
    model.begin();
    meet = stretchOf(model.course).meet;
    careless = model.course.start + between(ATTENTIVE);
    music.begin(model.course.start, memory);
  };
  /** As the menu does it: silence, a new run from where the ground stands, and in a moment it begins. */
  const startOver = () => {
    // The pause, and then the button in it: that run is over, and nothing of it is taken up again.
    music.quiet();
    music.quiet();
    story.laps += 1;
    model = createRunModel({ score, lights, startBeats: beats });
    memory = createSongMemory(score);
    pilot = createAutopilot();
    careful = Number.NEGATIVE_INFINITY;
    careless = Number.POSITIVE_INFINITY;
    waits = RETURNING;
  };
  const steer = () => {
    if (player === 'trips') return;
    if (player === 'child') {
      if (beats > careless) {
        careful = beats + between(FOR_FUN);
        careless = careful + between(ATTENTIVE);
      }
      if (beats < careful) {
        // What he lets go by is gone: he does not jump for it later.
        pilot.steer(Object.create(model, { press: { value: () => undefined }, release: { value: () => undefined } }) as typeof model);
        if (time < hops) return;
        hops = time + between(HOPS);
        model.release();
        model.press();
        return;
      }
    }
    pilot.steer(model);
  };
  const self: Performance = {
    seconds: Number.POSITIVE_INFINITY,
    get lead() {
      return lead;
    },
    get memory() {
      return sung;
    },
    get stretches() {
      return stretches;
    },
    story,
    finaleAt: Number.POSITIVE_INFINITY,
    get beats() {
      return beats;
    },
    step() {
      if (!begun) begin();
      time += FIXED_STEP;
      beats += (FIXED_STEP * tempo()) / 60;
      if (waits > 0 && (waits -= FIXED_STEP) <= 0) begin();
      if (player === 'child' && story.laps === 1 && beats > model.course.start + STARTS_OVER.entry * phraseBeats(score) + STARTS_OVER.beat) {
        startOver();
      }
      steer();
      for (const event of model.step(FIXED_STEP)) {
        if (event.type === 'collect') {
          const { note } = event;
          const phrase = model.course.phrases[note.phrase].written;
          story.caught += 1;
          if (phrase) memory.caught(phrase, note.index);
          const sound = soundingOf(note, event.touch);
          if (!sound) continue;
          music.note({ ...sound, midi: note.midi }, event.inARow);
          lead.push({ ...sound, midi: note.midi, from: secondsOf(sound.beat), value: note.value });
        }
        if (event.type === 'jump') {
          story.jumps.push(time);
          music.cue('jump', event.count);
        }
        if (event.type === 'hit') {
          story.stumbles += 1;
          story.hits.push(time);
          music.cue('stumble');
        }
        if (event.type === 'shield-ready' || event.type === 'shielded') music.cue(event.type);
        if (event.type === 'shielded') story.shields += 1;
        if (event.type === 'phrase') {
          const { index, start, beats: length, written } = event.phrase;
          story.heads += written?.notes.length ?? 0;
          // What the world is going to answer with is taken by the music: it is seen on its way.
          const { takeAnswer } = memory;
          let answer: ReturnType<typeof takeAnswer> = null;
          memory.takeAnswer = () => (answer = takeAnswer());
          music.phrase(index, start);
          memory.takeAnswer = takeAnswer;
          const answering = written === null;
          stretches.push({ name: score.form[index], from: secondsOf(start), to: secondsOf(start + length), answering, open: answering && !answer });
          for (const { at, beats: value, step } of (answer as WrittenPhrase | null)?.notes ?? []) {
            sung.push({ beat: start + at, beats: value, midi: midiOf(score, step), from: secondsOf(start + at), value: valueOf(value) });
          }
        }
        if (event.type === 'passed' && event.phrase.written) memory.passed(event.phrase.written);
        if (event.type === 'complete') {
          const start = stretchOf(model.course).theme;
          const ending = memory.ending();
          music.finale(start, ending);
          self.finaleAt = secondsOf(start);
          const last = ending[ending.length - 1];
          self.seconds = secondsOf(start + last.beat + last.beats + TAIL_BEATS);
          for (const { from, phrase, score: world } of endingOf(score)) {
            const to = secondsOf(start + from + phraseBeats(world));
            stretches.push({ name: 'end', from: secondsOf(start + from), to, answering: false, open: false });
          }
          for (const note of ending) {
            if (note.lead) lead.push({ ...note, beat: start + note.beat, from: secondsOf(start + note.beat), value: valueOf(note.beats) });
          }
        }
      }
      if (!met && beats >= meet) {
        met = true;
        music.cue('found');
      }
    },
    frame(at) {
      music.frame({ time: at, beats, tempo: tempo(), light: Number.isFinite(self.seconds) ? 1 : model.light });
    }
  };
  return self;
};

/** This one lets a third of the notes go by, does not see every wave, runs out of breath in the middle and begins again. */
const TRIES = { note: 0.62, attack: 0.72 };
const CHILD_AT_THE_SHORE = 395950;
/** As long as somebody needs to press the button after he has lost. */
const PRESSES = 1.5;
/** Chomper rises for this long before his first warning, and the song already counts. */
const SETS_OFF = 1.3;

/** Chomper: the bot plays the rules of the encounter, then the four songs. */
const encounterOf = (music: Music, player: Player, seed = CHILD_AT_THE_SHORE): Performance => {
  const score = songs.chomper;
  const { M } = score.phrases;
  const memory = createSongMemory(score);
  let encounter = new ChomperEncounter();
  let bot = createCueBot();
  /** What Chomper gave back before the energy ran out stays his: the next try begins where the song was. */
  let kept = 0;
  const look = () => {
    const now = encounter.snapshot();
    const notes = now.notes + kept;
    return { ...now, notes, phase: notes >= CHOMPER_RULES.notesToWin ? ('won' as const) : now.phase };
  };
  const chance = seeded(seed);
  const child = player === 'child';
  let tries = { cycle: -1, note: true, attack: true };
  const story = { heads: 0, caught: 0, stumbles: 0, shields: 0, laps: 1, jumps: [] as number[], hits: [] as number[] };
  const lead: Written[] = [];
  let sung: Written[] = [];
  const stretches: Stretch[] = [];
  let beats = 8;
  let time = 0;
  let waits = 0;
  let begun = false;
  let round = -1;
  /** The rules count in whole steps, so the beat is read from them each time. */
  const secondsOf = (beat: number) => time + ((beat - beats) * 60) / score.bpm;
  const written = (beat: number, { beats: length, value, step }: (typeof M.notes)[number]): Written =>
    ({ beat, beats: length, midi: midiOf(score, step), from: secondsOf(beat), value });
  const self: Performance = {
    seconds: Number.POSITIVE_INFINITY,
    lead,
    get memory() {
      return sung;
    },
    stretches,
    story,
    finaleAt: Number.POSITIVE_INFINITY,
    step() {
      if (!begun) {
        begun = true;
        music.begin(8, memory);
        if (!child) encounter.start();
        else {
          waits = SETS_OFF;
          beats = 8 + songBeat({ phase: 'warning', phaseElapsed: -SETS_OFF, cycle: 0 });
        }
      }
      time += FIXED_STEP;
      const before = look();
      if (before.phase === 'won') {
        beats += (FIXED_STEP * score.bpm) / 60;
        return;
      }
      if (before.phase === 'lost') {
        if ((waits -= FIXED_STEP) > 0) return;
        kept = before.notes;
        encounter = new ChomperEncounter();
        bot = createCueBot();
        tries.cycle = round = -1;
        story.laps += 1;
        begun = false;
        return;
      }
      if (before.phase === 'ready') {
        beats += (FIXED_STEP * score.bpm) / 60;
        if ((waits -= FIXED_STEP) <= 0) encounter.start();
        return;
      }
      if (child && tries.cycle !== before.cycle) {
        tries = { cycle: before.cycle, note: (1 + chance()) / 2 < TRIES.note, attack: (1 + chance()) / 2 < TRIES.attack };
      }
      if (bot(before) && (!child || tries[before.phase === 'recovery' ? 'note' : 'attack']) && encounter.jump()) {
        story.jumps.push(time);
        music.cue('jump', encounter.snapshot().jumpsUsed);
      }
      encounter.advance(FIXED_STEP);
      const now = look();
      if (now.phase !== 'won') beats = 8 + songBeat(now);
      if (Math.floor((beats - 8) / 8) > round) {
        round += 1;
        story.heads += 1;
        const start = 8 + round * 8;
        stretches.push({ name: `M${now.notes}`, from: secondsOf(start), to: secondsOf(start + 8), answering: false, open: false });
        for (const note of M.notes.slice(0, now.notes)) sung.push(written(start + note.at, note));
      }
      if (now.lives < before.lives) {
        story.stumbles += 1;
        story.hits.push(time);
        music.cue('stumble');
      }
      if (now.notes > before.notes) {
        const note = M.notes[now.notes - 1];
        memory.caught(M, now.notes - 1);
        story.caught += 1;
        const beat = noteBeat(beats);
        music.note({ beat, beats: note.beats, midi: midiOf(score, note.step) }, now.notes);
        lead.push(written(beat, note));
        // The song lets him speak.
        sung = sung.filter(({ from }) => from < time);
      }
      if (now.phase === 'lost') {
        music.quiet();
        waits = PRESSES;
      }
      if (now.phase === 'won') {
        const start = songStart(beats);
        const ending = memory.ending();
        music.finale(start, ending);
        self.finaleAt = secondsOf(start);
        const last = ending[ending.length - 1];
        self.seconds = secondsOf(start + last.beat + last.beats + TAIL_BEATS);
        for (const { from, score: world } of endingOf(score)) {
          const to = secondsOf(start + from + phraseBeats(world));
          stretches.push({ name: `end ${world.chapter}`, from: secondsOf(start + from), to, answering: false, open: false });
        }
        for (const note of ending) {
          lead.push({ ...note, beat: start + note.beat, from: secondsOf(start + note.beat), value: valueOf(note.beats) });
        }
      }
    },
    frame(at) {
      const { phase, notes } = look();
      if (phase === 'lost') return;
      music.frame({ time: at, beats, tempo: score.bpm, light: notes / CHOMPER_RULES.notesToWin });
    }
  };
  return self;
};

export interface RenderOptions {
  /** One part of the band alone, or everything but one. */
  only?: Part;
  without?: Part | readonly Part[];
  /** Nobody makes room for the answers. */
  flat?: boolean;
  /** Which band plays on the first planet: a, b or c. */
  variant?: string;
  player?: Player;
  /** Which child, when it is not the usual one. */
  seed?: number;
  /** The menu is open from a second of the performance on, for so long: everything stops, and goes on again. */
  pauses?: ReadonlyArray<readonly [at: number, seconds: number]>;
  /** The loudspeaker of the menu is off from a second of the file on, for so long: the song goes on in silence. */
  mutes?: ReadonlyArray<readonly [at: number, seconds: number]>;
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

/** Everything that can sound, from when to when. What has no end stays for the whole song. */
const countSources = (context: BaseAudioContext) => {
  const all: Array<{ from: number; to: number }> = [];
  for (const name of ['createBufferSource', 'createOscillator', 'createConstantSource'] as const) {
    const make = (context[name] as () => AudioScheduledSourceNode).bind(context);
    (context as unknown as Record<string, () => AudioScheduledSourceNode>)[name] = () => {
      const node = make();
      const life = { from: Number.NaN, to: Number.POSITIVE_INFINITY };
      const { start, stop } = node;
      node.start = (at = 0, ...rest: number[]) => {
        life.from = Math.max(at, context.currentTime);
        all.push(life);
        (start as (...given: number[]) => void).call(node, at, ...rest);
      };
      node.stop = (at = 0) => {
        life.to = Math.max(at, context.currentTime);
        stop.call(node, at);
      };
      return node;
    };
  }
  return (seconds: number) => {
    // One that ends as the next begins is not beside it.
    const moves = all.flatMap(({ from, to }) => [[from, 1], [to - 1e-6, -1]] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let [now, most, when] = [0, 0, 0];
    for (const [at, one] of moves) {
      now += one;
      if (now > most) [most, when] = [now, at];
    }
    const stay = all.filter(({ to }) => to === Number.POSITIVE_INFINITY).length;
    // The heart goes on after a song: its last beats are not something left behind.
    /** How many there are every fiftieth of a second. */
    const over = Array.from({ length: Math.floor(seconds * 50) }, (_, index) => all.reduce((sum, { from, to }) => sum + (from <= index / 50 && to > index / 50 ? 1 : 0), 0));
    return { most, when, stay, over, late: all.filter(({ from, to }) => from < seconds - 1.5 && to > seconds && Number.isFinite(to)).length };
  };
};

/** What happens to this child, without a sound. To choose one. */
export const rehearse = (id: ChapterId, seed: number) => {
  let memory: SongMemory | null = null;
  const deaf = {
    note() {}, cue() {}, finale() {}, quiet() {},
    begin: (_start: number, given: SongMemory) => (memory = given),
    phrase: (index: number) => songs[id].form[index] === 'R' && memory?.takeAnswer()
  } as unknown as Music;
  const song = id === 'chomper' ? encounterOf({ ...deaf, frame() {} }, 'child', seed) : runOf(id, deaf, 'child', seed);
  while (!Number.isFinite(song.seconds)) song.step();
  return { ...song.story, answers: song.stretches.filter(({ answering }) => answering).map(({ open }) => (open ? 'open' : 'sung')) };
};

export const render = async (id: ChapterId, options: RenderOptions = {}) => {
  const { only, without, variant, flat = false, player = 'perfect', phone = false, seed, pauses = [], mutes = [] } = options;
  const mix: Mix = {};
  if (only) for (const part of PARTS) mix[part] = part === only ? 1 : 0;
  for (const part of [without ?? []].flat()) mix[part] = 0;
  /**
   * Every volume an answer moves: where it stands, and where the last thing asked
   * of it leaves it. (Its `value` is only kept up to date while something sounds.)
   */
  const volumes: Array<{ stands: number; left: number }> = [];
  const perform = (context: BaseAudioContext, to: AudioNode, atOnce: boolean) => {
    const watch = (volume: AudioParam, stands: number) => {
      const seen = { stands, left: volume.value };
      volumes.push(seen);
      for (const how of ['setValueAtTime', 'linearRampToValueAtTime'] as const) {
        const ask = volume[how].bind(volume);
        volume[how] = (value: number, at: number) => ask((seen.left = value), at);
      }
    };
    const music = createChapterMusic(songs[id], context, to, { mix, atOnce, watch, flat, ...(variant ? { variant } : {}) });
    return { music, song: id === 'chomper' ? encounterOf(music, player, seed) : runOf(id, music, player, seed) };
  };
  // Once on paper, to know how long it lasts.
  const paper = new OfflineAudioContext(1, 1, RATE);
  const plan = perform(paper, paper.destination, false);
  while (!Number.isFinite(plan.song.seconds)) plan.song.step();
  plan.music.dispose();
  volumes.length = 0;

  const seconds = plan.song.seconds + pauses.reduce((sum, [, length]) => sum + length, 0);
  const context = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
  withoutSome(context, options);
  const sounding = countSources(context);
  let bytes = 0;
  const { createBuffer } = context;
  context.createBuffer = (channels, length, rate) => {
    bytes += 4 * channels * length;
    return createBuffer.call(context, channels, length, rate);
  };
  /** How far the limiter at the way out was pressed, in dB, picture by picture. */
  const held: number[] = [];
  const limiters: DynamicsCompressorNode[] = [];
  const { createDynamicsCompressor } = context;
  context.createDynamicsCompressor = () => {
    const limiter = createDynamicsCompressor.call(context);
    limiters.push(limiter);
    return limiter;
  };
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
  if (mutes.length) {
    const speaker = context.createGain();
    for (const [at, length] of mutes) {
      speaker.gain.setTargetAtTime(0, at, 0.03);
      speaker.gain.setTargetAtTime(1, at + length, 0.03);
    }
    speaker.connect(out);
    out = speaker;
  }
  const { music, song } = perform(context, out, true);
  let played = 0;
  let stopped = 0;
  const left = [...pauses];
  for (let picture = 0; picture < Math.floor(seconds * PICTURES); picture += 1) {
    void context.suspend(picture / PICTURES).then(() => {
      if (left.length && played >= left[0][0] * PICTURES) {
        stopped = Math.round((left.shift() as readonly [number, number])[1] * PICTURES);
        music.quiet();
      }
      if (stopped > 0) stopped -= 1;
      else {
        if (played) for (let step = 0; step < 60 / PICTURES; step += 1) song.step();
        song.frame(picture / PICTURES);
        played += 1;
      }
      // Its needle falls from the end of the scale during the first seconds of any render.
      if (picture > 3 * PICTURES) held.push(Math.max(0, ...limiters.map(({ reduction }) => -(reduction || 0))));
      void context.resume();
    });
  }
  const buffer = await context.startRendering();
  const [l, r] = [buffer.getChannelData(0), buffer.getChannelData(1)];
  /** What one single speaker says. */
  const data = l.map((value, i) => (value + r[i]) / 2);
  const { lead, memory, stretches, story, finaleAt } = song;
  return {
    left: l, right: r, data, lead, memory, stretches, story, finaleAt, seconds,
    /** Nothing may be left hanging when it is over. */
    after: {
      volumes: volumes.length,
      /** Megabytes of everything that was computed. */
      tables: bytes / 1e6,
      away: volumes.filter(({ stands, left }) => Math.abs(left / stands - 1) > 0.001).length,
      ...sounding(seconds),
      held: { most: Math.max(...held), share: held.filter((decibels) => decibels > 0.5).length / held.length }
    }
  };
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
