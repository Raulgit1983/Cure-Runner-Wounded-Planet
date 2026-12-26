import { createAir, createDust, createPad, createSub } from '../instruments/electronics';
import { createInstrumentKit, midiToHz, type InstrumentKit } from '../instruments/kit';
import { createPercussion, type Percussion } from '../instruments/percussion';
import { answerOf, CABIN, createSpace, ECHO, HALL, ROOM, type Space } from '../space';

/**
 * What holds the band together, one thing at a time: percussion, rooms, echo,
 * the way out and the machines. Rendered offline by `ground.mjs` and measured
 * outside. No part of the game imports this folder.
 */
interface Stage {
  context: OfflineAudioContext;
  kit: InstrumentKit;
  drums: Percussion;
  /** Runs something when the clock gets there, as a picture would. */
  when(at: number, run: (now: number) => void): void;
}
interface Scene {
  seconds: number;
  build(stage: Stage, out: AudioNode): void;
}

const send = (context: BaseAudioContext, share: number, to: AudioNode) => {
  const node = context.createGain();
  node.gain.value = share;
  node.connect(to);
  return node;
};
/** The pluck of the first planet, dry: the sound its echo was made for. */
const pluck = ({ context, kit }: Stage, to: AudioNode, at: number, midi: number, level = 0.3) => {
  for (const [ratio, seconds, share, type] of [[1, 0.62, 1, 'triangle'], [2, 0.3, 0.28, 'sine'], [5.4, 0.05, 0.1, 'sine']] as const) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = midiToHz(midi) * ratio;
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.exponentialRampToValueAtTime(level * share, at + 0.004);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    oscillator.connect(envelope).connect(to);
    kit.run(oscillator, at, at + seconds + 0.02, [envelope]);
  }
};
const tone = ({ context, kit }: Stage, to: AudioNode, from: number, until: number, hertz: number, level: number, type: OscillatorType = 'sine') => {
  const oscillator = context.createOscillator();
  oscillator.type = type;
  oscillator.frequency.value = hertz;
  const volume = context.createGain();
  volume.gain.setValueAtTime(0, from);
  volume.gain.linearRampToValueAtTime(level, from + 0.02);
  volume.gain.setValueAtTime(level, until - 0.02);
  volume.gain.linearRampToValueAtTime(0, until);
  oscillator.connect(volume).connect(to);
  kit.run(oscillator, from, until, [volume]);
};
const hiss = ({ context, kit }: Stage, to: AudioNode, from: number, until: number, level: number) => {
  const source = context.createBufferSource();
  source.buffer = kit.noise;
  source.loop = true;
  const volume = send(context, level, to);
  source.connect(volume);
  kit.run(source, from, until, [volume]);
};

const BPM = 112;
const BEAT = 60 / BPM;
/** The chords of the first planet and eight notes of its tune, for the ear only. */
const CHORDS = [[52, 55, 62], [52, 57, 60], [50, 57, 60], [50, 55, 57]];
const BASS = [36, 33, 38, 31];
const TUNE = [64, 67, 69, 67, 64, 62, 60, 62, 64, 67, 69, 72, 69, 67, 64, 67];

const groove = (withSpace: boolean): Scene => ({
  seconds: 0.2 + 8 * 4 * BEAT + 4,
  build(stage, out) {
    const { context, kit, drums, when } = stage;
    const space: Space = createSpace(context, out);
    space.mix.gain.value = 0.7;
    space.tempo(0, BEAT);
    const place = (room: number, hall: number, echo = 0) => {
      const here = send(context, 1, space.mix);
      if (withSpace) {
        here.connect(send(context, room, space.room('workshop')));
        here.connect(send(context, hall, space.room('hall')));
        if (echo) here.connect(send(context, echo, space.echo(ECHO)));
      }
      return here;
    };
    const skin = place(0.2, 0.05);
    const wood = place(0.3, 0.16);
    const breath = place(0.1, 0.5);
    const lead = place(0.22, 0.28, 0.3);
    const pad = createPad(kit, withSpace ? space.chorus().input : space.mix, 0.1);
    if (withSpace) space.chorus().out.connect(send(context, 0.35, space.room('hall')));
    const sub = createSub(kit);
    const dust = createDust(kit, place(0.2, 0.2));
    const air = createAir(kit, place(0, 0.3), 'forest');
    dust.level(0, 0.02);
    air.tune(0, 62);
    air.level(0, 0.03, 4);
    pad.open(0.2);
    const bars = 8;
    const at = (beat: number) => 0.2 + beat * BEAT;
    for (let bar = 0; bar < bars; bar += 1) {
      const from = bar * 4;
      when(Math.max(0, at(from) - 0.05), (now) => {
        pad.chord(at(from), CHORDS[bar % 4]);
        pad.brightness(now, bar / (bars - 1));
      });
      drums.heart(skin, at(from), 0.32);
      drums.heart(skin, at(from + 2), 0.26);
      sub(skin, { at: at(from), seconds: BEAT * 1.4, midi: BASS[bar % 4], level: 0.14 });
      sub(skin, { at: at(from + 2.5), seconds: BEAT * 0.9, midi: BASS[bar % 4], level: 0.12 });
      if (bar >= 2) for (let step = 0; step < 8; step += 1) drums.shake(wood, at(from + step / 2), step % 2 ? 0.075 : 0.035);
      if (bar >= 4) for (const beat of [1, 3]) drums.knock(wood, at(from + beat), 0.11);
      if (bar >= 4) for (const beat of [1, 3]) drums.brush(wood, at(from + beat), 0.07);
      if (bar === 3 || bar === 7) drums.swell(breath, at(from + 4), 0.13, BEAT * 2);
      if (bar % 4 < 2 || bar >= 4) for (let beat = 0; beat < 4; beat += 1) pluck(stage, lead, at(from + beat), TUNE[(bar * 4 + beat) % 16], 0.24);
    }
    pad.close(at(bars * 4), 'rings');
  }
});

const dry = (level: number): Scene['build'] => (stage, out) => {
  const { drums } = stage;
  drums.shield(out, 0.1, level);
};
const throughSpace = (build: (stage: Stage, space: Space) => void): Scene['build'] => (stage, out) => {
  build(stage, createSpace(stage.context, out));
};

export const scenes: Record<string, Scene> = {
  heart: { seconds: 2, build: ({ drums }, out) => [0.4, 0.32, 0.16].forEach((level, i) => drums.heart(out, 0.1 + i * 0.6, level, level * 2.5)) },
  shake: { seconds: 4.3, build: ({ drums }, out) => { for (let i = 0; i < 16; i += 1) drums.shake(out, 0.1 + i * 0.25, 0.3); } },
  brush: { seconds: 4.3, build: ({ drums }, out) => { for (let i = 0; i < 10; i += 1) drums.brush(out, 0.1 + i * 0.4, 0.3); } },
  knock: { seconds: 4.3, build: ({ drums }, out) => { for (let i = 0; i < 10; i += 1) drums.knock(out, 0.1 + i * 0.4, 0.3); } },
  swell: { seconds: 5, build: ({ drums }, out) => { drums.swell(out, 1, 0.3, BEAT); drums.swell(out, 3, 0.3, BEAT * 2); drums.swell(out, 4.5, 0.3, 0.4); } },
  stumble: { seconds: 1, build: ({ drums }, out) => drums.stumble(out, 0.1, 0.3) },
  shield: { seconds: 1.4, build: dry(0.3) },
  sub: { seconds: 7, build: ({ kit }, out) => [28, 31, 36, 41, 47].forEach((midi, i) => createSub(kit)(out, { at: 0.1 + i * 1.3, seconds: i === 4 ? 0.25 : 1, midi, level: 0.3 })) },
  // For the ear: the white keys from E to E, then the four chords of the first planet.
  subScale: {
    seconds: 0.2 + 24 * BEAT,
    build: ({ kit }, out) => {
      const sub = createSub(kit);
      [28, 29, 31, 33, 35, 36, 38, 40].forEach((midi, i) => sub(out, { at: 0.1 + i * BEAT, seconds: BEAT, midi, level: 0.3 }));
      BASS.forEach((midi, i) => {
        sub(out, { at: 0.1 + (8 + i * 4) * BEAT, seconds: BEAT * 2, midi, level: 0.3 });
        sub(out, { at: 0.1 + (10.5 + i * 4) * BEAT, seconds: BEAT * 1.5, midi, level: 0.24 });
      });
    }
  },
  pad: {
    seconds: 16,
    build: ({ kit, when }, out) => {
      const pad = createPad(kit, out, 0.3);
      pad.chord(0, CHORDS[0]);
      pad.open(0);
      [0, 0.5, 1].forEach((light, i) => when(i * 5, (now) => pad.brightness(now, light)));
      when(12, (now) => pad.chord(now, CHORDS[1]));
      when(14, (now) => pad.close(now, 'cut'));
    }
  },
  dust: { seconds: 20, build: ({ kit }, out) => createDust(kit, out).level(0, 0.3, 0.3) },
  forest: { seconds: 30, build: ({ kit }, out) => { const air = createAir(kit, out, 'forest'); air.tune(0, 50); air.level(0, 0.3, 0.6); } },
  shore: { seconds: 30, build: ({ kit }, out) => { const air = createAir(kit, out, 'shore'); air.tune(0, 52); air.level(0, 0.3, 0.6); } },
  // Quiet enough to stay in the straight part of the curve and under the limiter.
  dryNoise: { seconds: 4, build: throughSpace((stage, space) => hiss(stage, space.mix, 0.2, 1.2, 0.02)) },
  roomNoise: { seconds: 4, build: throughSpace((stage, space) => hiss(stage, space.room('workshop'), 0.2, 1.2, 0.02)) },
  hallNoise: { seconds: 5, build: throughSpace((stage, space) => hiss(stage, space.room('hall'), 0.2, 1.2, 0.02)) },
  drySound: { seconds: 4, build: throughSpace((stage, space) => pluck(stage, space.mix, 0.2, 67, 0.05)) },
  roomSound: { seconds: 4, build: throughSpace((stage, space) => pluck(stage, space.room('workshop'), 0.2, 67, 0.05)) },
  hallSound: { seconds: 5, build: throughSpace((stage, space) => pluck(stage, space.room('hall'), 0.2, 67, 0.05)) },
  echoSound: { seconds: 5, build: throughSpace((stage, space) => { space.tempo(0, BEAT); pluck(stage, space.echo(ECHO), 0.2, 67, 0.05); }) },
  echoTone: { seconds: 5, build: throughSpace((stage, space) => { space.tempo(0, BEAT); tone(stage, space.echo(ECHO), 0.1, 4.8, 1000, 0.03); }) },
  // A stumble (half tempo for 0.75 s) must not bend it; a new song must move it, without a crackle.
  echoBends: {
    seconds: 8,
    build: throughSpace((stage, space) => {
      for (let i = 0; i < 240; i += 1) {
        const at = i / 30;
        const beat = at > 2 && at < 2.75 ? BEAT * 2 : at > 5 ? 0.5 : BEAT;
        stage.when(at, (now) => space.tempo(now, beat));
      }
      tone(stage, space.echo(ECHO), 0.1, 5.6, 440, 0.02);
      // Knocks to measure the distance with.
      for (const at of [0.5, 3, 7]) stage.drums.knock(space.echo(ECHO), at, 0.05);
    })
  },
  ensembleSaw: { seconds: 6, build: throughSpace((stage, space) => tone(stage, space.chorus().input, 0.1, 5.9, 220, 0.03, 'sawtooth')) },
  ensembleNoise: { seconds: 6, build: throughSpace((stage, space) => hiss(stage, space.chorus().input, 0.1, 5.9, 0.02)) },
  drive: { seconds: 6, build: throughSpace((stage, space) => [0.05, 0.2, 0.5, 1, 2].forEach((level, i) => tone(stage, space.mix, 0.1 + i * 1.1, 1.1 + i * 1.1, 440, level))) },
  overload: {
    seconds: 3,
    build: throughSpace((stage, space) => {
      // Far more than the band will ever do.
      for (let i = 0; i < 8; i += 1) {
        stage.drums.heart(space.mix, 0.2 + i * 0.3, 2);
        tone(stage, space.mix, 0.1, 2.8, 130.8 * (i + 1), 0.4);
      }
    })
  },
  edge: { seconds: 0.5, build: throughSpace((stage, space) => stage.drums.knock(space.mix, 0.1, 0.05)) },
  edgeDry: { seconds: 0.5, build: (stage, out) => stage.drums.knock(out, 0.1, 0.05) },
  groove: groove(true),
  grooveDry: groove(false)
};

export const render = async (name: string, rate = 44100) => {
  const { seconds, build } = scenes[name];
  const context = new OfflineAudioContext(2, Math.round(seconds * rate), rate);
  const kit = createInstrumentKit(context);
  const later = new Map<number, Array<(now: number) => void>>();
  build({
    context,
    kit,
    drums: createPercussion(kit),
    when(at, run) {
      // The clock of an offline context can only stop between blocks.
      const stop = (Math.round((at * rate) / 128) * 128) / rate;
      later.set(stop, [...(later.get(stop) ?? []), run]);
    }
  }, context.destination);
  for (const [stop, runs] of later) {
    if (stop === 0) runs.forEach((run) => run(0));
    else void context.suspend(stop).then(() => {
      runs.forEach((run) => run(context.currentTime));
      void context.resume();
    });
  }
  const started = performance.now();
  const sound = await context.startRendering();
  return { left: sound.getChannelData(0), right: sound.getChannelData(1), rendering: performance.now() - started };
};

/** Milliseconds each thing takes to compute, and what it weighs. */
export const cost = (rate = 48000) => {
  const time = (run: () => void) => {
    const started = performance.now();
    run();
    return Number((performance.now() - started).toFixed(1));
  };
  const context = new OfflineAudioContext(2, 128, rate);
  let bytes = 0;
  const { createBuffer } = context;
  context.createBuffer = (channels, length, itsRate) => {
    bytes += channels * length * 4;
    return createBuffer.call(context, channels, length, itsRate);
  };
  const kit = createInstrumentKit(context);
  const result: Record<string, number> = {};
  const weigh = (name: string, run: () => void) => {
    const before = bytes;
    result[`${name} ms`] = time(run);
    result[`${name} kB`] = Math.round((bytes - before) / 1024);
  };
  weigh('percussion', () => createPercussion(kit).prepare());
  weigh('space', () => createSpace(context));
  weigh('room table', () => answerOf(ROOM, rate));
  weigh('hall table', () => answerOf(HALL, rate));
  weigh('dust', () => createDust(kit, context.destination).level(0, 0.02));
  weigh('air', () => createAir(kit, context.destination, 'forest').level(0, 0.02));
  weigh('pad', () => createPad(kit, context.destination));
  return result;
};
