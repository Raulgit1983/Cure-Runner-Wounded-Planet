/**
 * An AudioContext made of paper, for the tests: it makes no sound and writes
 * down who starts when, and what every knob is told to do.
 */
type Move =
  | { kind: 'set' | 'linear' | 'exponential'; value: number; at: number }
  | { kind: 'target'; value: number; at: number; curve: number };

export class FakeParam {
  value = 0;
  readonly moves: Move[] = [];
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
      value = move.kind === 'target' ? settle(move.at) : move.value;
      towards = move.kind === 'target' ? move : null;
      from = move.at;
    }
    return settle(time);
  }
}

export class FakeNode {
  readonly to: Array<FakeNode | FakeParam> = [];
  readonly gain = new FakeParam();
  readonly frequency = new FakeParam();
  readonly detune = new FakeParam();
  readonly delayTime = new FakeParam();
  readonly Q = new FakeParam();
  readonly threshold = new FakeParam();
  readonly knee = new FakeParam();
  readonly ratio = new FakeParam();
  readonly attack = new FakeParam();
  readonly release = new FakeParam();
  type = '';
  wave: Float32Array | null = null;
  startsAt = Number.NaN;
  endsAt = Number.POSITIVE_INFINITY;
  onended: (() => void) | null = null;
  connected = true;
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

export class FakeContext {
  currentTime = 0;
  state = 'running';
  outputLatency = 0;
  readonly destination = new FakeNode();
  readonly nodes: FakeNode[] = [];
  readonly oscillators: FakeNode[] = [];
  private make = () => {
    const node = new FakeNode();
    this.nodes.push(node);
    return node;
  };
  createGain = this.make;
  createBiquadFilter = this.make;
  createDelay = this.make;
  createDynamicsCompressor = this.make;
  createOscillator = () => {
    const node = this.make();
    this.oscillators.push(node);
    return node;
  };
  createPeriodicWave = (_real: Float32Array, partials: Float32Array) => partials;

  /** Lets time pass, and tells every sound that is over. */
  goTo(time: number) {
    this.currentTime = time;
    for (const oscillator of this.oscillators) {
      if (oscillator.endsAt > time || !oscillator.onended) continue;
      const { onended } = oscillator;
      oscillator.onended = null;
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

/** The envelope an oscillator goes through: the last volume before its voice. */
export const envelopeOf = (oscillator: FakeNode): FakeParam => {
  let node: FakeNode | FakeParam | undefined = oscillator;
  while (node instanceof FakeNode && !node.gain.moves.length) [node] = node.to;
  if (!(node instanceof FakeNode)) throw new Error('This sound has no envelope.');
  return node.gain;
};
