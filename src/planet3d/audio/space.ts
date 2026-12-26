import { bandpass, onePole, seeded, toBuffer } from './instruments/seeded';

/**
 * Where the band plays: three rooms to choose from, echoes that keep the beat,
 * a chorus for strings, and the way out to the speaker. One object for a whole
 * song. The rooms are computed here: a few first reflections, then a cloud of
 * them that dies away, its top before its middle, never the same left and right.
 * Nothing but the way out is built before somebody asks for it.
 *
 * Everything sent to an input at full strength comes back about as loud as it
 * went in, spread over its time: a send of 0.2 is a room 14 dB under the dry
 * sound. The dry sound itself goes to `mix`.
 */
export interface Space {
  /** Everything ends here. Its gain is the volume of the whole song. */
  readonly mix: GainNode;
  /** Sends. Connect a gain of 0.05 to 0.4 to them. */
  room(name: PlaceName): GainNode;
  echo(spec: EchoSpec): GainNode;
  /** An insert for strings and pads: send them to `input` instead of to `mix`; `out` is already in `mix`, and can be sent to a room too. */
  chorus(): { readonly input: GainNode; readonly out: GainNode };
  /** One beat lasts this long. A tempo that bends for a moment does not bend the echoes. */
  tempo(now: number, beatSeconds: number): void;
  /** What comes back from rooms and echoes steps aside for a written silence: at once, and slowly back. */
  rest(at: number, seconds: number): void;
  dispose(): void;
}
/**
 * `walls`: two walls of wood and nothing else, for a tune that must stay clear.
 * `nook`: the same walls with a short soft tail behind. `cabin`: more tail than walls.
 */
export type PlaceName = 'walls' | 'nook' | 'cabin' | 'workshop' | 'hall';
/** One tape. */
export interface EchoSpec {
  /** From one repetition to the next. */
  beats: number;
  /** How much of each comes again. Never near 1. */
  again: number;
  /** Lowpass of the tape in Hz: each time round it is duller. */
  tone: number;
  /** How uneven its motor is, in seconds. */
  wow?: number;
}

export interface Place {
  seconds: number;
  seed: number;
  /** Seconds until 60 dB less: under 400 Hz, around 1 kHz, 3 kHz and above 5 kHz. */
  decay: readonly [number, number, number, number];
  /** How strong each of those four is at the start. */
  colour: readonly [number, number, number, number];
  /** Air and wood swallow the top: a lowpass that starts at the first and halves every so many seconds. */
  dulls: readonly [hertz: number, halves: number];
  /** Keeps the middle colour to itself, so that low and high can die much sooner than it. */
  apart?: boolean;
  /** Nothing comes back before this. */
  gap: number;
  /** How long the cloud takes to become thick. */
  thick: number;
  /** First reflections: when, how strong, and from where (-1 left, 1 right). */
  walls: ReadonlyArray<readonly [at: number, level: number, side: number]>;
  /** How dull a wall is, as a lowpass in Hz. */
  wood: number;
  /** Energy of the first reflections against the cloud. */
  close: number;
  /**
   * Said the other way round: the walls answer as loud as they were spoken to,
   * and the cloud has this share of their energy. A send of 0.1 is then a wall
   * 20 dB under the voice, whatever is behind it.
   */
  behind?: number;
  /** What is lower than this, in Hz, does not go in: a small speaker makes mud of it. */
  mud: number;
}

export const ROOM: Place = {
  seconds: 0.52,
  seed: 0x3a17,
  decay: [0.48, 0.52, 0.38, 0.2],
  colour: [0.5, 1, 0.95, 0.6],
  dulls: [11000, 0.1],
  gap: 0.004,
  thick: 0.012,
  walls: [
    [0.0053, 1, -0.6], [0.0079, 0.86, 0.7], [0.0117, 0.74, 0.25], [0.0151, 0.66, -0.8],
    [0.0203, 0.56, 0.85], [0.0262, 0.46, -0.35], [0.0331, 0.38, 0.5], [0.0427, 0.3, -0.7]
  ],
  wood: 3400,
  close: 0.75,
  mud: 190
};
/**
 * Two walls of wood and a short soft tail behind them, from an engineer's ear:
 * walls at 31 and 47 ms, one on each side, a tail that waits 18 ms and takes
 * 0.52, 0.83 and 0.43 s to fall 60 dB in 60-250, 250-2000 and 2000-8000 Hz.
 * The touch of a note stays in front of it, clean.
 */
export const CABIN: Place = {
  seconds: 0.95,
  seed: 0x5b39,
  decay: [0.46, 1, 0.48, 0.32],
  apart: true,
  colour: [0.6, 1, 0.9, 0.55],
  dulls: [9000, 0.4],
  gap: 0.018,
  thick: 0.01,
  // As far aside as a panorama of 0.34 puts a voice: one ear hears each 5 dB louder.
  walls: [[0.031, 1, -0.75], [0.047, 0.84, 0.75]],
  wood: 3800,
  close: 0.5,
  mud: 130
};
export const WALLS: Place = { ...CABIN, seconds: 0.06, behind: 0 };
export const NOOK: Place = { ...CABIN, behind: 0.5 };
export const HALL: Place = {
  seconds: 1.95,
  seed: 0x71c3,
  decay: [1.75, 2.15, 1.5, 0.7],
  colour: [0.7, 1, 0.9, 0.6],
  dulls: [12000, 0.42],
  gap: 0.016,
  thick: 0.07,
  walls: [
    [0.0171, 1, 0.6], [0.0234, 0.86, -0.7], [0.0313, 0.76, -0.2], [0.0389, 0.68, 0.85],
    [0.0467, 0.6, -0.85], [0.0573, 0.5, 0.3]
  ],
  wood: 4200,
  close: 0.16,
  mud: 230
};
const PLACES: Readonly<Record<PlaceName, Place>> = { walls: WALLS, nook: NOOK, cabin: CABIN, workshop: ROOM, hall: HALL };
/** Borders between the four colours of a cloud. */
const BORDERS = [400, 1900, 5000] as const;
const DULLEST = 1400;
/** What left and right share of each colour. Low sounds come from everywhere, as they do in a room. */
const SHARED = [0.75, 0.42, 0.34, 0.3] as const;

/** The answer of a place to one single click, left and right. Each side is as strong as the click in the middle of the voice. */
export const answerOf = (place: Place, rate: number): [Float32Array, Float32Array] => {
  const length = Math.round(place.seconds * rate);
  const from = Math.round(place.gap * rate);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  const thickens = Math.exp(-1 / (place.thick * rate));
  const [slow, middle, quick] = BORDERS.map((hertz) => onePole(hertz, rate));
  const [fade0, fade1, fade2, fade3] = place.decay.map((seconds) => Math.exp(-Math.log(1000) / (seconds * rate)));
  /** One noise, cut in four colours that fade each at its own pace, into one side or both. */
  const cloud = (next: () => number, into: readonly Float32Array[], share: (colour: number) => number) => {
    let [level0, level1, level2, level3] = place.colour.map((level, colour) => level * share(colour));
    let state0 = 0;
    let state1 = 0;
    let state2 = 0;
    let first0 = 0;
    let first1 = 0;
    let first2 = 0;
    let thin = 1;
    let near = 0;
    let far = 0;
    let dull = 1;
    const under = new Float64Array(5);
    const over = new Float64Array(4);
    const [one, other = null] = into;
    for (let i = from; i < length; i += 1) {
      // What is above each border goes on to the next one.
      let rest = next();
      first0 += (rest - first0) * slow;
      state0 += (first0 - state0) * slow;
      rest -= state0;
      first1 += (rest - first1) * middle;
      state1 += (first1 - state1) * middle;
      rest -= state1;
      let body = state1;
      if (place.apart) {
        for (let k = 0; k < under.length; k += 1) body -= under[k] += (body - under[k]) * slow;
        for (let k = 0; k < over.length; k += 1) body = over[k] += (body - over[k]) * middle;
      }
      first2 += (rest - first2) * quick;
      state2 += (first2 - state2) * quick;
      rest -= state2;
      if ((i - from) % 64 === 0) dull = onePole(Math.max(DULLEST, place.dulls[0] * 2 ** (-(i - from) / (place.dulls[1] * rate))), rate);
      near += ((state0 * level0 + body * level1 + state2 * level2 + rest * level3) * (1 - thin) - near) * dull;
      far += (near - far) * dull;
      one[i] += far;
      if (other) other[i] += far;
      level0 *= fade0;
      level1 *= fade1;
      level2 *= fade2;
      level3 *= fade3;
      thin *= thickens;
    }
  };
  const own = (colour: number) => Math.sqrt(1 - SHARED[colour] ** 2);
  if (place.behind !== 0) {
    cloud(seeded(place.seed), [left, right], (colour) => SHARED[colour]);
    cloud(seeded(place.seed * 3 + 1), [left], own);
    cloud(seeded(place.seed * 7 + 5), [right], own);
  }

  const energy = (table: Float32Array) => {
    let sum = 0;
    for (let i = 0; i < length; i += 1) sum += table[i] * table[i];
    return sum;
  };
  /** How strong a table is where tunes are, against the click that asked for it. */
  const strength = (table: Float32Array) => {
    const heard = bandpass(900, 0.6, rate);
    const click = bandpass(900, 0.6, rate);
    let sum = 0;
    let one = 0;
    for (let i = 0; i < length; i += 1) {
      const value = heard(table[i]);
      sum += value * value;
      if (i > 1000) continue;
      const straight = click(i ? 0 : 1);
      one += straight * straight;
    }
    return Math.sqrt(sum / one);
  };
  const scale = (table: Float32Array, factor: number) => {
    for (let i = 0; i < length; i += 1) table[i] *= factor;
  };
  // The walls, each one a soft knock of its own instead of a bare click.
  const early = [new Float32Array(length), new Float32Array(length)];
  const dull = onePole(place.wood, rate);
  for (const [at, level, side] of place.walls) {
    early.forEach((table, ear) => {
      const near = Math.sqrt((1 + side * (ear ? 1 : -1)) / 2);
      // The far ear hears it a third of a millisecond later.
      const start = Math.round((at + 0.00035 * (1 - near)) * rate);
      let first = 0;
      let second = 0;
      for (let i = start; i < start + 0.003 * rate && i < length; i += 1) {
        first += ((i === start ? 1 : 0) - first) * dull;
        second += (first - second) * dull;
        table[i] += second * level * (0.3 + 0.7 * near);
      }
    });
  }
  const fixed = place.behind !== undefined;
  [left, right].forEach((table, ear) => {
    if (place.behind) scale(table, Math.sqrt((place.behind * energy(early[ear])) / energy(table)));
    else if (!fixed) {
      scale(table, 1 / Math.sqrt(energy(table)));
      scale(early[ear], Math.sqrt(place.close / energy(early[ear])));
    }
    for (let i = 0; i < length; i += 1) {
      const end = Math.min(1, (length - 1 - i) / (0.12 * length));
      table[i] = (table[i] + early[ear][i]) * end;
    }
    if (!fixed) scale(table, 1 / strength(table));
  });
  return [left, right];
};

/** Straight for quiet sounds, rounder the louder they are, with a little of the even partials of a tube. */
const LEAN = 0.16;
export const DRIVE_ROOM = 4;
export const warmth = (x: number) => {
  const rest = Math.tanh(LEAN);
  return (Math.tanh(x * 0.9 + LEAN) - rest) / (0.9 * (1 - rest * rest));
};

/** Threshold and knee in dB, ratio, attack and release in seconds: one that holds the song, and one that only watches the door. */
const WARM = [-14, 14, 4, 0.006, 0.2] as const;
const PLAIN = [-3, 2, 20, 0.002, 0.12] as const;
/** Every browser makes up for what a limiter could take away: 1.37 dB with these numbers. The plain way out gives that back. */
const GIVEN_BACK = 0.854;

/** The echo as the first planet had it. */
export const ECHO: EchoSpec = { beats: 0.75, again: 0.34, tone: 2100, wow: 0.0005 };
const LONGEST_ECHO = 1.4;
/** How far the returns step back in a written silence: 12 dB. */
const ASIDE = 0.25;
/** A tempo has to stay this long before the echo follows it: a stumble is over sooner. */
const BELIEVES = 1.1;

/** `later` takes the work of each room, to do it when there is time: until then that room is silent. */
export const createSpace = (
  context: BaseAudioContext,
  destination: AudioNode = context.destination,
  later: (work: () => void) => void = (work) => work(),
  warm = false
): Space => {
  const nodes: AudioNode[] = [];
  const keep = <T extends AudioNode>(node: T) => {
    nodes.push(node);
    return node;
  };
  const gain = (value: number, to?: AudioNode) => {
    const node = keep(context.createGain());
    node.gain.value = value;
    if (to) node.connect(to);
    return node;
  };
  const filter = (type: BiquadFilterType, frequency: number, q: number, to?: AudioNode) => {
    const node = keep(context.createBiquadFilter());
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    if (to) node.connect(to);
    return node;
  };
  /** Always as many channels, whatever arrives: a room that changes its mind clicks. */
  const channels = <T extends AudioNode>(node: T, count: number) => {
    node.channelCount = count;
    node.channelCountMode = 'explicit';
    return node;
  };
  const running: OscillatorNode[] = [];
  const turning = (hertz: number, depth: number, to: AudioParam, wave?: PeriodicWave) => {
    const oscillator = keep(context.createOscillator());
    if (wave) oscillator.setPeriodicWave(wave);
    oscillator.frequency.value = hertz;
    oscillator.connect(gain(depth)).connect(to);
    oscillator.start();
    running.push(oscillator);
  };
  /** Places a single voice between two speakers, with nothing a browser may lack: -1 left, 1 right. */
  const placed = (from: AudioNode, side: number, level: number, to: ChannelMergerNode) => {
    const turn = ((side + 1) * Math.PI) / 4;
    from.connect(gain(level * Math.cos(turn) * Math.SQRT2)).connect(to, 0, 0);
    from.connect(gain(level * Math.sin(turn) * Math.SQRT2)).connect(to, 0, 1);
  };

  const limiterOf = ([threshold, knee, ratio, attack, release]: readonly number[]) => {
    const limiter = keep(context.createDynamicsCompressor());
    limiter.threshold.value = threshold;
    limiter.knee.value = knee;
    limiter.ratio.value = ratio;
    limiter.attack.value = attack;
    limiter.release.value = release;
    return limiter;
  };
  const mix = channels(gain(1), 2);
  if (warm) {
    const limiter = limiterOf(WARM);
    // A hair under full scale, for the first moment of a knock the limiter is still waking up for.
    limiter.connect(gain(0.9, destination));
    // The curve leans to one side; what stands still of that is taken away again.
    const level = filter('highpass', 24, 0.7, limiter);
    const tube = keep(context.createWaveShaper());
    tube.curve = Float32Array.from({ length: 8193 }, (_, i) => warmth((i / 4096 - 1) * DRIVE_ROOM));
    tube.connect(level);
    // Room above full scale, so that the end of the curve is never reached.
    mix.connect(gain(1 / DRIVE_ROOM, tube));
  } else {
    const guard = limiterOf(PLAIN);
    mix.connect(guard);
    guard.connect(gain(GIVEN_BACK, destination));
  }

  /** Whatever comes back from somewhere, together: it can step aside for a silence. */
  const returns = channels(gain(1, mix), 2);

  const roomFor = (place: Place) => {
    const convolver = keep(context.createConvolver());
    // The tables already have their right strength.
    convolver.normalize = false;
    later(() => {
      convolver.buffer = toBuffer(context, answerOf(place, context.sampleRate));
    });
    convolver.connect(returns);
    const input = channels(gain(1), 2);
    input.connect(channels(filter('highpass', place.mud, 0.6, convolver), 2));
    return input;
  };

  // The motor of an old machine, never quite even. All the tapes hang on it.
  let motor: GainNode | null = null;
  const motorOf = () => {
    if (motor) return motor;
    motor = gain(1);
    for (const hertz of [0.61, 0.23]) {
      const oscillator = keep(context.createOscillator());
      oscillator.frequency.value = hertz;
      oscillator.connect(motor);
      oscillator.start();
      running.push(oscillator);
    }
    return motor;
  };
  let beat = 0;
  interface Echo {
    input: GainNode;
    tempo(now: number): void;
  }
  // One tape with two tracks that change places each time round, so it goes a
  // little to the left, a little to the right, and is duller each time. The loop
  // has one single way out: with two, a browser may begin it at either.
  const echoFor = ({ beats, again, tone, wow = 0 }: EchoSpec): Echo => {
    const input = channels(gain(1), 1);
    const tape = channels(keep(context.createDelay(LONGEST_ECHO + 0.1)), 2);
    tape.delayTime.value = 0.4;
    const worn = channels(filter('highpass', 130, 0.5), 2);
    tape.connect(channels(filter('lowpass', tone, 0.5, worn), 2));
    const tracks = keep(context.createChannelSplitter(2));
    worn.connect(tracks);
    const loop = keep(context.createChannelMerger(2));
    tracks.connect(loop, 0, 1);
    tracks.connect(loop, 1, 0);
    loop.connect(channels(gain(again, tape), 2));
    const first = keep(context.createChannelMerger(2));
    input.connect(first, 0, 0);
    first.connect(tape);
    if (wow) {
      const depth = gain(wow);
      motorOf().connect(depth);
      depth.connect(tape.delayTime);
    }
    const sides = keep(context.createChannelMerger(2));
    const heard = channels(gain(1), 2);
    [-0.4, 0.4].forEach((side, track) => {
      const from = gain(1);
      tracks.connect(from, track);
      placed(from, side, 1, sides);
    });
    sides.connect(heard).connect(returns);

    let echoSeconds = 0;
    let wanted = 0;
    let wantedSince = 0;
    const setEcho = (at: number) => {
      echoSeconds = wanted;
      tape.delayTime.setValueAtTime(wanted, at);
    };
    return {
      input,
      tempo(now) {
        const asked = Math.min(LONGEST_ECHO, beats * beat);
        if (Math.abs(asked - wanted) > 0.004) {
          wanted = asked;
          wantedSince = now;
        }
        if (Math.abs(wanted - echoSeconds) < 0.002) return;
        if (!echoSeconds) {
          setEcho(now);
        } else if (now - wantedSince >= BELIEVES) {
          // Moving the head of a tape is heard, so the echo closes its eyes while it moves.
          heard.gain.setTargetAtTime(0, now, 0.03);
          setEcho(now + 0.16);
          heard.gain.setTargetAtTime(1, now + 0.18, 0.06);
        }
      }
    };
  };

  // Three players for one string: each a few cents from the others, always moving.
  const chorusOf = () => {
    const input = channels(gain(1), 1);
    const out = channels(gain(1), 2);
    const strings = keep(context.createChannelMerger(2));
    strings.connect(out).connect(mix);
    placed(input, 0, 0.86, strings);
    // The lowest tones stay with the one in the middle.
    const air = channels(filter('highpass', 170, 0.5), 1);
    input.connect(air);
    [[-0.9, 0.0083], [0.1, 0.0117], [0.9, 0.0151]].forEach(([side, seconds], index) => {
      const line = keep(context.createDelay(0.05));
      line.delayTime.value = seconds;
      air.connect(line);
      // A slow turn with a small quick one on top, a third of the way round for each player.
      const real = new Float32Array(12);
      const imag = new Float32Array(12);
      for (const [partial, strength] of [[1, 1], [11, 0.055]]) {
        const phase = (index * partial * 2 * Math.PI) / 3;
        real[partial] = strength * Math.sin(phase);
        imag[partial] = strength * Math.cos(phase);
      }
      turning(0.53, 0.0011, line.delayTime, context.createPeriodicWave(real, imag, { disableNormalization: true }));
      placed(line, side, 0.26, strings);
    });
    return { input, out };
  };

  const rooms = new Map<PlaceName, GainNode>();
  const echoes = new Map<string, Echo>();
  let chorus: ReturnType<typeof chorusOf> | null = null;

  return {
    mix,
    room(name) {
      let input = rooms.get(name);
      if (!input) rooms.set(name, (input = roomFor(PLACES[name])));
      return input;
    },
    echo(spec) {
      const key = [spec.beats, spec.again, spec.tone, spec.wow ?? 0].join(' ');
      let tape = echoes.get(key);
      if (!tape) {
        echoes.set(key, (tape = echoFor(spec)));
        if (beat) tape.tempo(context.currentTime);
      }
      return tape.input;
    },
    chorus: () => (chorus ??= chorusOf()),
    tempo(now, beatSeconds) {
      beat = beatSeconds;
      for (const tape of echoes.values()) tape.tempo(now);
    },
    rest(at, seconds) {
      returns.gain.setTargetAtTime(ASIDE, at, 0.02);
      returns.gain.setTargetAtTime(1, at + seconds, 0.09);
    },
    dispose() {
      for (const oscillator of running) oscillator.stop();
      for (const node of nodes) node.disconnect();
    }
  };
};
