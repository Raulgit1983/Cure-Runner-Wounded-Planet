import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** The smallest Web Audio double that records what was started and connected. */
class FakeContext {
  static last: FakeContext;
  static initialState = 'running';
  state = FakeContext.initialState;
  currentTime = 1;
  baseLatency = 0;
  destination = { name: 'speakers' };
  oscillators: Array<{ start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; onended?: () => void; disconnect: ReturnType<typeof vi.fn> }> = [];
  gains: Array<{ connect: ReturnType<typeof vi.fn>; gain: { value: number } }> = [];
  wake: Array<() => void> = [];
  suspend = vi.fn(async () => { this.state = 'suspended'; });
  resume = vi.fn(() => new Promise<void>((resolve) => {
    this.wake.push(() => { this.state = 'running'; resolve(); });
  }));
  close = vi.fn(async () => { this.state = 'closed'; });
  constructor() { FakeContext.last = this; }
  private param = () => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
  createGain() {
    const node = { gain: this.param(), connect: vi.fn(), disconnect: vi.fn() };
    this.gains.push(node);
    return node;
  }
  createBiquadFilter() { return { frequency: this.param(), connect: vi.fn(), disconnect: vi.fn() }; }
  createDynamicsCompressor() {
    return {
      threshold: this.param(), knee: this.param(), ratio: this.param(), attack: this.param(), release: this.param(),
      connect: vi.fn(), disconnect: vi.fn()
    };
  }
  createOscillator() {
    const node = { frequency: this.param(), connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn() };
    this.oscillators.push(node);
    return node;
  }
}

const load = async () => {
  const { createReactiveAudioLayer } = await import('./reactiveAudioLayer');
  const { audioCueBus } = await import('./audioCueBus');
  const { getSharedAudioOutput } = await import('./sharedAudioOutput');
  return { layer: createReactiveAudioLayer(), audioCueBus, getSharedAudioOutput };
};
const settle = async () => { for (let i = 0; i < 5; i += 1) await Promise.resolve(); };

let page: EventTarget & { hidden: boolean };
let now = 0;

beforeEach(() => {
  vi.resetModules();
  FakeContext.initialState = 'running';
  page = Object.assign(new EventTarget(), { hidden: false });
  now = 1000;
  vi.stubGlobal('window', { AudioContext: FakeContext });
  vi.stubGlobal('document', page);
  vi.stubGlobal('performance', { now: () => now });
});
afterEach(() => vi.unstubAllGlobals());

describe('ReactiveAudioLayer', () => {
  it('starts, stops and releases every voice of a cue', async () => {
    const { audioCueBus } = await load();
    audioCueBus.unlockFromGesture();
    audioCueBus.emit({ type: 'spark_collect', intensity: 1, chain: 3 });
    audioCueBus.emit({ type: 'chain_success', intensity: 1, chain: 3 });
    const { oscillators } = FakeContext.last;
    expect(oscillators).toHaveLength(3);
    for (const oscillator of oscillators) {
      expect(oscillator.start).toHaveBeenCalledOnce();
      expect(oscillator.stop.mock.calls[0]![0]).toBeGreaterThan(oscillator.start.mock.calls[0]![0]);
      oscillator.onended!();
      expect(oscillator.disconnect).toHaveBeenCalledOnce();
    }
  });

  it('plays a cue that wakes the context at once, and drops one that waited', async () => {
    FakeContext.initialState = 'suspended';
    const { audioCueBus } = await load();
    audioCueBus.unlockFromGesture();
    audioCueBus.emit({ type: 'reserve_spent', intensity: 1 });
    now += 201;
    audioCueBus.emit({ type: 'spark_collect', intensity: 1 });
    FakeContext.last.wake.forEach((wake) => wake());
    await settle();
    expect(FakeContext.last.oscillators).toHaveLength(1);
  });

  it('sleeps while the page is hidden and wakes with it', async () => {
    const { audioCueBus } = await load();
    audioCueBus.unlockFromGesture();
    const context = FakeContext.last;
    page.hidden = true;
    page.dispatchEvent(new Event('visibilitychange'));
    expect(context.suspend).toHaveBeenCalledOnce();
    audioCueBus.emit({ type: 'jump_player', intensity: 1 });
    expect(context.resume).not.toHaveBeenCalled();
    page.hidden = false;
    page.dispatchEvent(new Event('visibilitychange'));
    expect(context.resume).toHaveBeenCalledOnce();
  });

  it('unlocks from any completed tap or key, until destroyed', async () => {
    const { layer, audioCueBus } = await load();
    const unlock = vi.fn();
    audioCueBus.subscribeUnlock(unlock);
    page.dispatchEvent(new Event('pointerup'));
    expect(unlock).toHaveBeenCalledOnce();
    page.dispatchEvent(new Event('click')); // already running: nothing to do
    expect(unlock).toHaveBeenCalledOnce();
    layer.destroy();
    page.dispatchEvent(new Event('keydown'));
    expect(unlock).toHaveBeenCalledOnce();
  });

  it('leaves the borrowed bus at unity, straight to the speakers', async () => {
    const { getSharedAudioOutput } = await load();
    const output = getSharedAudioOutput()!;
    const bus = output.destination as unknown as FakeContext['gains'][number];
    expect(bus.gain.value).toBe(1);
    expect(bus.connect).toHaveBeenCalledWith(FakeContext.last.destination);
  });

  it('is silent, and breaks nothing, where the browser refuses a context', async () => {
    vi.stubGlobal('window', { AudioContext: class { constructor() { throw new Error('no audio'); } } });
    const { audioCueBus, getSharedAudioOutput } = await load();
    expect(() => {
      audioCueBus.unlockFromGesture();
      audioCueBus.emit({ type: 'spark_collect', intensity: 1, chain: 3 });
    }).not.toThrow();
    expect(getSharedAudioOutput()).toBeNull();
  });
});
