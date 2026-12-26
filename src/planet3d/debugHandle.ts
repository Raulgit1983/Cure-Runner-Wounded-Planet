import { listSelectableCharacters, type PlayableCharacterId } from '@/game/content/playableCharacters';
import { isChapterId } from './chapters/registry';
import type { ChapterId, ModeState, SymbolId } from './contracts';
import { symbols } from './game/notation';
import type { QualityTier } from './core/qualityLadder';
import type { JourneyFlow } from './journey/flow';
import type { Place } from './journey/journeyMachine';
import type { Light } from './render/pipeline';
import type { JourneyRuntime, Ledger, RuntimeState } from './runtime';

export type DebugState = RuntimeState & {
  chapter: ChapterId;
  flow: Place;
  paused: boolean;
  hero: PlayableCharacterId;
  mode: ModeState;
};

/** DEV only. Lets a script jump to any moment of any world and look at it. */
export interface PlanetDebugHandle {
  /** Puts another world up, ready to step. */
  chapter(id: ChapterId): Promise<DebugState>;
  hero(id: PlayableCharacterId): Promise<DebugState>;
  /** Past the opening and the entry card, into the world. */
  begin(): DebugState;
  /** From a fresh start, plays until that moment and draws it. Throws if it never comes. */
  moment(name: string, limit?: number): Promise<DebugState>;
  moments(): string[];
  /** The screens around the worlds. */
  flow(to: 'entry' | 'ending' | 'poster'): Promise<DebugState>;
  /** Overrides the system's reduced motion; null gives it back. */
  calm(on: boolean | null): void;
  ledger(): Ledger;
  /** Runs only: goes on to a beat of the song. */
  beat(n: number): DebugState;
  /** Stops the live loop, advances the simulation and draws one picture. */
  step(seconds: number): DebugState;
  getState(): DebugState;
  /** Light of the world, 0..1, applied at once. */
  setProgress(progress: number): DebugState;
  setQuality(tier: QualityTier | null): DebugState;
  /** Seconds into the opening shot; pass Infinity to skip it. */
  setIntro(seconds: number): DebugState;
  /** Back to the live loop. */
  resume(): void;
  /** What the scene wrote into the picture as it stands: its brightest value, and the pixels that are not numbers. */
  light(): Light;
  /** A competent player takes over (or lets go). Works with `step` and live. */
  autoplay(on: boolean): DebugState;
  /** Steps until the condition holds or `limit` seconds pass, then draws. */
  until(test: (state: DebugState) => boolean, limit?: number): DebugState;
  readonly runtime: JourneyRuntime;
}

declare global {
  interface Window {
    __planet3d?: PlanetDebugHandle;
  }
}

/**
 * `entry-…`: the chosen hero in the middle of showing who he is, and the three
 * changing places. `symbols` opens the page of the written values, and
 * `symbols-ssss` (or any other symbol) plays that one.
 */
const MOMENTS_OF_THE_FLOW = ['opening', 'entry', 'entry-change', 'entry-run', 'entry-jump', 'entry-pose', 'symbols'];

/** These are what happens to someone who does nothing. */
const WITHOUT_PLAYER = ['hit', 'bubble', 'lost'];

export const attachDebugHandle = (
  runtime: JourneyRuntime,
  flow: JourneyFlow,
  setCalm: (on: boolean | null) => void
) => {
  const state = (): DebugState => ({
    ...runtime.getState(),
    chapter: flow.state.chapter,
    flow: flow.state.place,
    paused: flow.paused,
    hero: flow.state.place === 'entry' ? flow.character : runtime.hero.id,
    mode: flow.mode?.getState() ?? { phase: 'none', collected: 0 }
  });
  const redraw = () => {
    runtime.step(0);
    return state();
  };
  const run = (test: () => boolean, limit: number) => {
    runtime.stop();
    for (let waited = 0; waited < limit; waited += 1 / 60) {
      if (test()) return true;
      runtime.advance(1 / 60);
    }
    return test();
  };

  /** The three on the entry card, stopped in the middle of something. */
  const showOff = async (name: string) => {
    await handle.flow('entry');
    const { character } = flow;
    const others = listSelectableCharacters().map(({ id }) => id).filter((id) => id !== character);
    flow.chooseCharacter(others[0]);
    if (name === 'entry-change') run(() => false, 0.25);
    else {
      flow.chooseCharacter(character);
      const wanted = { 'entry-run': 'run', 'entry-jump': 'air', 'entry-pose': 'pose' }[name];
      if (!wanted) throw new Error(`No moment called ${name}. There are: ${handle.moments().join(', ')}`);
      run(() => flow.lineUp?.acting === wanted, 6);
      run(() => false, name === 'entry-jump' ? 0.22 : name === 'entry-pose' ? 1.4 : 0.7);
    }
    return redraw();
  };

  const handle: PlanetDebugHandle = {
    runtime,
    async chapter(id) {
      runtime.stop();
      await flow.jump(id);
      return redraw();
    },
    async hero(id) {
      await flow.cast(id);
      return redraw();
    },
    begin() {
      runtime.stop();
      flow.begin();
      return redraw();
    },
    moments: () => [...MOMENTS_OF_THE_FLOW, ...Object.keys(flow.mode?.moments ?? {})],
    async moment(name, limit = 200) {
      await handle.chapter(flow.state.chapter);
      if (name === 'opening') return handle.setIntro(1.1);
      if (name === 'entry') return handle.flow('entry');
      if (name.startsWith('entry-')) return showOff(name);
      if (name.startsWith('symbols')) {
        const symbol = name.slice('symbols-'.length);
        flow.begin();
        run(() => flow.canPause, 2);
        flow.pause();
        const page = flow.symbols();
        if (symbol in symbols) page?.play(symbol as SymbolId);
        return state();
      }
      if (name !== 'ready') flow.begin();
      flow.mode?.autoplay(!WITHOUT_PLAYER.includes(name));
      const test = flow.mode?.moments[name];
      if (!test) throw new Error(`No moment called ${name}. There are: ${handle.moments().join(', ')}`);
      if (!run(() => test(flow.mode?.getState() ?? { phase: 'none', collected: 0 }), limit)) {
        throw new Error(`${name} did not come in ${limit} s.`);
      }
      return redraw();
    },
    async flow(to) {
      if (to === 'poster') {
        flow.poster();
        return state();
      }
      if (to === 'entry') {
        await handle.chapter(flow.state.chapter);
        runtime.skipIntro();
        run(() => flow.state.place === 'entry', 12);
        // Tiburoncín needs a moment to come round behind the three.
        run(() => false, 1.2);
        return redraw();
      }
      return handle.moment('card');
    },
    calm: setCalm,
    ledger: () => runtime.ledger(),
    beat(n) {
      run(() => Number(flow.mode?.getState().beat) >= n, 200);
      return redraw();
    },
    autoplay(on) {
      flow.mode?.autoplay(on);
      return state();
    },
    until(test, limit = 200) {
      run(() => test(state()), limit);
      return redraw();
    },
    step(seconds) {
      runtime.step(seconds);
      return state();
    },
    getState: state,
    setProgress(progress) {
      runtime.stop();
      runtime.setProgress(progress, true);
      return redraw();
    },
    setQuality(tier) {
      runtime.setQuality(tier);
      return redraw();
    },
    setIntro(seconds) {
      runtime.stop();
      runtime.skipIntro();
      if (Number.isFinite(seconds)) runtime.rig.introTime = seconds;
      runtime.step(1 / 60);
      return state();
    },
    resume: () => runtime.start(),
    light() {
      if (!runtime.measure) throw new Error('The picture cannot be measured in this build.');
      return runtime.measure();
    }
  };
  window.__planet3d = handle;

  // `?scene=planet3d&chapter=…&hero=…&at=…`: straight to one picture.
  const query = new URLSearchParams(window.location.search);
  const at = query.get('at');
  const wantedHero = listSelectableCharacters().find(({ id }) => id === query.get('hero'));
  void (async () => {
    if (wantedHero) await flow.cast(wantedHero.id);
    if (at) await handle.moment(at);
  })().catch((error: unknown) => console.error('[planet3d]', error));

  return () => {
    delete window.__planet3d;
  };
};

/** `?chapter=` of the DEV address, if it names a world. */
export const chapterFromAddress = (search: string): ChapterId | undefined => {
  const id = new URLSearchParams(search).get('chapter');
  return isChapterId(id) ? id : undefined;
};
