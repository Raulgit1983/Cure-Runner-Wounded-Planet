import type { Voices } from './voices';

/**
 * An AudioContext made of paper, for the tests: it makes no sound and writes
 * down who starts when, and what every knob is told to do.
 */
type Move =
  | { kind: 'set' | 'linear' | 'exponential'; value: number; at: number }
  | { kind: 'target'; value: number; at: number; curve: number }
  | { kind: 'drawn'; value: number; at: number; values: Float32Array; seconds: number };

export class FakeParam {
  readonly moves: Move[] = [];
  constructor(public value = 0) {}
  setValueAtTime(value: number, at: number) {
    this.moves.push({ kind: 'set', value, at });
    return this;
  }
  linearRampToValueAtTime(value: number, at: number) {
    this.moves.push({ kind: 'linear', value, at });
    return this;
  }
  exponentialRampToValueAtTime(value: number, at: number) {
    this.moves.push({ kind: 'exponential', value, at });
    return this;
  }
  setTargetAtTime(value: number, at: number, curve: number) {
    this.moves.push({ kind: 'target', value, at, curve });
    return this;
  }
  setValueCurveAtTime(values: Float32Array, at: number, seconds: number) {
    this.moves.push({ kind: 'drawn', value: values[values.length - 1], at, values, seconds });
    return this;
  }
  cancelScheduledValues(at: number) {
    this.moves.splice(0, this.moves.length, ...this.moves.filter((move) => move.at < at));
    return this;
  }
  /** The value a browser would have at that time. */
  read(time: number) {
    let value = this.value;
    let from = 0;
    let towards: { value: number; curve: number } | null = null;
    const settle = (until: number) => (towards ? towards.value + (value - towards.value) * Math.exp(-(until - from) / towards.curve) : value);
    for (const move of this.moves) {
      if (move.at > time) {
        if (move.kind === 'linear') return value + ((move.value - value) * (time - from)) / (move.at - from);
        if (move.kind === 'exponential') return value * (move.value / value) ** ((time - from) / (move.at - from));
        break;
      }
      if (move.kind === 'drawn' && time < move.at + move.seconds) {
        const place = ((time - move.at) / move.seconds) * (move.values.length - 1);
        const index = Math.floor(place);
        const next = move.values[index + 1] ?? move.value;
        return move.values[index] + (next - move.values[index]) * (place - index);
      }
      value = move.kind === 'target' ? settle(move.at) : move.value;
      towards = move.kind === 'target' ? move : null;
      from = move.at;
    }
    return settle(time);
  }
}

type Kind = 'gain' | 'late' | 'other';
/** One class for every kind of node: each uses the knobs it has. */
export class FakeNode {
  readonly to: Array<FakeNode | FakeParam> = [];
  readonly gain = new FakeParam(1);
  readonly frequency = new FakeParam();
  readonly detune = new FakeParam();
  readonly playbackRate = new FakeParam(1);
  readonly offset = new FakeParam(1);
  readonly pan = new FakeParam();
  readonly delayTime = new FakeParam();
  readonly Q = new FakeParam();
  readonly threshold = new FakeParam();
  readonly knee = new FakeParam();
  readonly ratio = new FakeParam();
  readonly attack = new FakeParam();
  readonly release = new FakeParam();
  type = '';
  wave: Float32Array | null = null;
  buffer: AudioBuffer | null = null;
  loop = false;
  startsAt = Number.NaN;
  endsAt = Number.POSITIVE_INFINITY;
  onended: (() => void) | null = null;
  connected = true;
  /** `late`: an echo or a room. What comes out of it is not the note itself. */
  constructor(readonly kind: Kind = 'other') {}
  connect(node: FakeNode | FakeParam) {
    this.to.push(node);
    return node;
  }
  disconnect() {
    this.connected = false;
  }
  setPeriodicWave(wave: Float32Array) {
    this.wave = wave;
  }
  start(at = 0) {
    this.startsAt = at;
  }
  stop(at = 0) {
    this.endsAt = at;
  }
}

/** Something the music asked its band for. */
export interface Asked {
  role: 'lead' | 'memory' | 'heart' | 'bass' | 'figure' | 'bell' | 'cue' | 'jump' | 'brush' | 'pad' | 'palette' | 'rest' | 'answer' | 'exit';
  at: number;
  seconds?: number;
  midi?: number;
  midis?: readonly number[];
  /** Brush, cue, movement of the pad, world, or what the answer does. */
  kind?: string;
  level?: number;
  far?: boolean;
  /** The first of a bar, or the last of a phrase. */
  first?: boolean;
  ends?: boolean;
  /** What began to sound for it, and knows when it ends: not what stays for the whole song. */
  sources: readonly FakeNode[];
}

const PAPER_RATE = 44100;

export class FakeContext {
  currentTime = 0;
  state = 'running';
  outputLatency = 0;
  readonly sampleRate = PAPER_RATE;
  readonly destination = new FakeNode();
  readonly nodes: FakeNode[] = [];
  /** Everything that can be started: oscillators, tables, constants. */
  readonly sources: FakeNode[] = [];
  /** Every table that was computed. */
  readonly buffers: AudioBuffer[] = [];
  readonly asked: Asked[] = [];
  private make = (kind: Kind = 'other') => {
    const node = new FakeNode(kind);
    this.nodes.push(node);
    return node;
  };
  private makeSource = () => {
    const node = this.make();
    this.sources.push(node);
    return node;
  };
  createGain = () => this.make('gain');
  createDelay = () => this.make('late');
  createConvolver = () => this.make('late');
  createBiquadFilter = () => this.make();
  createDynamicsCompressor = () => this.make();
  createWaveShaper = () => this.make();
  createStereoPanner = () => this.make();
  createChannelMerger = () => this.make();
  createChannelSplitter = () => this.make();
  createOscillator = this.makeSource;
  createBufferSource = this.makeSource;
  createConstantSource = this.makeSource;
  createPeriodicWave = (_real: Float32Array, partials: Float32Array) => partials;
  createBuffer = (numberOfChannels: number, length: number, sampleRate: number) => {
    const channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
    const buffer = {
      numberOfChannels,
      length,
      sampleRate,
      duration: length / sampleRate,
      getChannelData: (channel: number) => channels[channel],
      copyToChannel: (from: Float32Array, channel: number) => channels[channel].set(from),
      copyFromChannel: (into: Float32Array, channel: number) => into.set(channels[channel].subarray(0, into.length))
    };
    this.buffers.push(buffer);
    return buffer;
  };

  /** Lets time pass, and tells every sound that is over. */
  goTo(time: number) {
    this.currentTime = time;
    for (const source of this.sources) {
      if (source.endsAt > time || !source.onended) continue;
      const { onended } = source;
      source.onended = null;
      onended();
    }
  }
  get asContext() {
    return this as unknown as BaseAudioContext;
  }
  get out() {
    return this.destination as unknown as AudioNode;
  }
}

/**
 * How loud a source is at that time where the band ends: every volume on its
 * way multiplied, by the way that leaves most. Echo and room do not count.
 */
export const loudness = (node: FakeNode, time: number, behind: readonly FakeNode[] = []): number => {
  if (node.kind === 'late' || time < node.startsAt || time >= node.endsAt) return 0;
  const own = node.kind === 'gain' ? Math.abs(node.gain.read(time)) : 1;
  const next = node.to.filter((other): other is FakeNode => other instanceof FakeNode && !behind.includes(other));
  if (!node.to.length) return own;
  return own * Math.max(0, ...next.map((other) => loudness(other, time, [...behind, node])));
};

/** The same band, and a list in `context.asked` of what it was asked for. */
export const recordVoices = (voices: Voices, context: FakeContext): Voices => {
  const listen = <A extends unknown[]>(play: (...given: A) => void, note: (...given: A) => Omit<Asked, 'sources'>) =>
    (...given: A) => {
      const before = context.sources.length;
      play(...given);
      context.asked.push({ ...note(...given), sources: context.sources.slice(before).filter(({ endsAt }) => endsAt < Number.POSITIVE_INFINITY) });
    };
  const { pad } = voices;
  return {
    ...voices,
    lead: listen(voices.lead, ({ at, seconds, midi, accent, ends }) => ({ role: 'lead', at, seconds, midi, level: accent, ends })),
    memory: listen(voices.memory, ({ at, seconds, midi, ends }, share) => ({ role: 'memory', at, seconds, midi, level: share, ends })),
    heart: listen(voices.heart, (at, level) => ({ role: 'heart', at, level })),
    bass: listen(voices.bass, (at, seconds, midi, first) => ({ role: 'bass', at, seconds, midi, first })),
    figure: listen(voices.figure, (at, midi) => ({ role: 'figure', at, midi })),
    bell: listen(voices.bell, (at, midi, level, far) => ({ role: 'bell', at, midi, level, far })),
    cue: listen(voices.cue, (at, kind, midi, level) => ({ role: 'cue', at, kind, midi, level })),
    jump: listen(voices.jump, (at, midi, first, level) => ({ role: 'jump', at, midi, first, level })),
    rest: listen(voices.rest, (at, seconds) => ({ role: 'rest', at, seconds })),
    brush: listen(voices.brush, (at, kind, level) => ({ role: 'brush', at, kind, level })),
    answer: listen(voices.answer, (at, kind) => ({ role: 'answer', at, kind })),
    exit: listen(voices.exit, (at, until, midi) => ({ role: 'exit', at, seconds: until - at, midi })),
    palette: listen(voices.palette, (kind) => ({ role: 'palette', at: context.currentTime, kind })),
    pad: {
      ...pad,
      chord: listen(pad.chord, (at, midis, seconds) => ({ role: 'pad', at, kind: 'chord', midis, seconds })),
      open: listen(pad.open, (at) => ({ role: 'pad', at, kind: 'open' })),
      close: listen(pad.close, (at, ringing) => ({ role: 'pad', at, kind: ringing ? 'ring' : 'cut' }))
    }
  };
};
