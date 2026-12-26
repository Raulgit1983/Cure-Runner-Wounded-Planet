import { CHOMPER_POSTER_LINE } from '@/game/content/chomperText';
import { listSelectableCharacters, type PlayableCharacterId } from '@/game/content/playableCharacters';
import { audioCueBus } from '@/game/services/audio/audioCueBus';
import { getSharedAudioOutput } from '@/game/services/audio/sharedAudioOutput';
import { localPreferenceStore } from '@/game/services/persistence/localPreferenceStore';
import { openCollaborationMessage } from '@/ui/CollaborationMessage';
import { confirmExit } from '@/ui/confirmExit';
import { JourneyPoster } from '@/ui/JourneyPoster';
import { askToLeave } from '../chapters/chomper/leaveQuestion';
import { chapterOrder, chapters, firstChapter } from '../chapters/registry';
import type { ChapterId, ChapterMode, ChapterModule, ChapterMusic, ModeHost, ModeMoment } from '../contracts';
import { armPanel, ASKED_FOR } from '../hud/arming';
import { make } from '../hud/dom';
import { createEndCard } from '../hud/endCard';
import { createEntryCard } from '../hud/entryCard';
import { createPausePanel } from '../hud/pausePanel';
import { openSymbolsPage, type SymbolsPage } from '../hud/symbolsPage';
import { createTravelVeil } from '../hud/travelVeil';
import { createRunMode } from '../run/runMode';
import type { JourneyRuntime } from '../runtime';
import type { Spot } from '../shell/bindInput';
import { naturalSize } from '../shell/naturalSize';
import { askAgain } from './askAgain';
import { createLineUp, type LineUp } from './lineUp';
import { backFrom, nextState, type JourneyEvent, type JourneyState } from './journeyMachine';
import { safeMusic } from './safeMusic';
import { reach, readReached } from './progress';
import { wordsOf } from './words';

/**
 * Takes the player from world to world: brings each one in, shows the words
 * around it, keeps the sound and the pause, and ends on the poster. What
 * happens inside a world is its mode's business.
 */
export interface JourneyFlow {
  readonly state: JourneyState;
  readonly mode: ChapterMode | null;
  /** Mounts a world and starts its opening. Rejects if it cannot be had. */
  open(id?: ChapterId): Promise<void>;
  readonly character: PlayableCharacterId;
  press(at?: Spot): void;
  drag(dx: number, dy: number): void;
  release(): void;
  pause(): void;
  resume(): void;
  readonly paused: boolean;
  readonly canPause: boolean;
  /** Whether the back gesture means something here, short of leaving. */
  readonly holds: boolean;
  back(): void;
  /** For the debug handle: from anywhere, without the veil. */
  jump(id: ChapterId): Promise<void>;
  begin(): void;
  chooseCharacter(id: PlayableCharacterId): void;
  /** For the debug handle: that hero, from wherever we are. */
  cast(id: PlayableCharacterId): Promise<void>;
  readonly lineUp: LineUp | null;
  poster(): void;
  /** The written values, over the pause panel. */
  symbols(): SymbolsPage | null;
  dispose(): void;
}

export interface FlowOptions {
  runtime: JourneyRuntime;
  dialog: HTMLElement;
  layer: HTMLElement;
  character: PlayableCharacterId;
  reducedMotion: () => boolean;
  /** Downloads a world's code. */
  fetchWorld(id: ChapterId): Promise<ChapterModule>;
  /** Large title over the opening shot. */
  setTitle(title: string): void;
  leave: () => void;
  /** The game goes on: the keyboard belongs to it again. */
  refocus: () => void;
}

/** The files of a world did not arrive: the device is fine, ask again. */
export class WorldOffline extends Error {}

const VEIL_MS = 260;
/** Time to let a voice fade before its nodes go. */
const HUSH_MS = 220;
const PRELOAD_AFTER_MS = 8000;
/** Of half the width of the screen: a finger that moved less than this only touched. */
const STILL = 0.07;
const SWIPE = 0.2;

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

export const createJourneyFlow = (options: FlowOptions): JourneyFlow => {
  const { runtime, layer, leave } = options;
  let state: JourneyState = { place: 'moving', chapter: firstChapter, paused: false };
  let mode: ChapterMode | null = null;
  let module: ChapterModule | null = null;
  let music: ChapterMusic | null = null;
  /** The three of the entry card, until the run has taken over. */
  let lineUp: LineUp | null = null;
  let character = options.character;
  let poster: JourneyPoster | null = null;
  let removePoster: (() => void) | null = null;
  let preload = 0;
  let disposed = false;
  /** The finger on the entry card: what it touched, and how far it went. */
  let touch: { on: PlayableCharacterId | null; dx: number; dy: number } | null = null;
  /** Grows with every journey to a world; an older one that arrives is dropped. */
  let trip = 0;
  /** Worlds that did not arrive the last time they were asked for. */
  const missed = new Set<ChapterId>();

  const modeLayer = make('div', 'planet3d__mode');
  layer.append(modeLayer);
  const status = make('p', 'planet3d__status');
  status.setAttribute('role', 'status');
  layer.append(status);

  /** Where we are, for the stylesheet; and what is behind a panel cannot be reached by key. */
  const go = (next: JourneyState) => {
    state = next;
    options.dialog.dataset.place = state.place;
    layer.inert = state.place === 'poster';
    modeLayer.inert = state.paused;
  };
  const send = (event: JourneyEvent) => {
    const next = nextState(state, event);
    const changed = next !== state;
    if (changed) go(next);
    return changed;
  };

  // ------------------------------------------------------------------ sound
  /** The world whose band this browser could not build: it is played in silence. */
  let soundless: ChapterModule | null = null;
  const openSound = () => {
    if (music || !module || module === soundless) return;
    try {
      const output = getSharedAudioOutput();
      if (output) {
        music = safeMusic(module.music.create(output.context, output.destination), (error) => {
          if (import.meta.env.DEV) console.error('[planet3d]', error);
        });
      }
    } catch (error) {
      soundless = module;
      if (import.meta.env.DEV) console.error('[planet3d]', error);
    }
  };
  /** From a tap: the first one may be what lets the browser make sound. */
  const wakeSound = () => {
    audioCueBus.unlockFromGesture();
    openSound();
  };
  const endSound = () => {
    const ending = music;
    music = null;
    ending?.quiet();
    // The context belongs to the app; leave it without a click.
    if (ending) window.setTimeout(() => ending.dispose(), HUSH_MS);
  };
  const audible = () => runtime.running && getSharedAudioOutput()?.context.state === 'running';
  /**
   * The child's switch. The song goes on in silence, so it is in its place when
   * it is heard again. It lasts as long as the journey: the first page never
   * finds itself mute without knowing why.
   */
  let muted = false;
  const mute = (on: boolean) => {
    if (on === muted) return;
    muted = on;
    const output = getSharedAudioOutput();
    const { gain } = (output?.destination ?? {}) as Partial<GainNode>;
    if (output) gain?.setTargetAtTime(on ? 0 : 1, output.context.currentTime, 0.03);
  };

  // ------------------------------------------------------------------ words
  const entry = createEntryCard(layer, listSelectableCharacters(), {
    begin: () => begin(),
    character: (id) => chooseCharacter(id),
    world: (id) => void travel(id)
  });
  const panel = createPausePanel(layer, {
    resume: () => resume(),
    again: () => again(),
    symbols: () => symbols(),
    leave: (from) => ask(from),
    sound: (on) => mute(!on)
  });
  const end = createEndCard(layer, {
    forward() {
      const { next } = chapters[state.chapter];
      if (next !== 'poster') void travel(next);
    },
    again: () => again(),
    // Never at once: this button lies under the thumb that kept the beat until now.
    leave: () => ask(),
    idea: () => {
      const { chapter } = state;
      if (chapter !== 'chomper') openCollaborationMessage(chapter);
    }
  });
  const veil = createTravelVeil(layer, { retry: () => void travel(state.chapter), leave });

  const showEntry = () => {
    const { chapter } = state;
    const words = wordsOf(chapter);
    const reached = chapterOrder.slice(0, chapterOrder.indexOf(readReached()) + 1);
    entry.show({
      ...words,
      character,
      current: chapter,
      worlds: reached.map((id) => ({ id, title: wordsOf(id).title }))
    });
  };

  // ----------------------------------------------------------------- worlds
  const reached = (moment: ModeMoment) => {
    const { next } = chapters[state.chapter];
    const { end: words } = wordsOf(state.chapter);
    if (moment === 'finale') {
      if (send({ type: 'finale' }) && next !== 'poster') reach(next);
    } else if (moment === 'line') {
      if (words) end.line(words.finishLabel);
    } else if (send({ type: 'done', poster: next === 'poster' })) {
      if (state.place === 'poster') showPoster();
      else if (words) end.show({ title: words.finishTitle, body: words.finishBody });
    }
  };

  const takeDown = () => {
    window.clearTimeout(preload);
    entry.hide();
    end.hide();
    panel.hide();
    removePoster?.();
    removePoster = null;
    poster = null;
    endSound();
    touch = null;
    page?.close();
    lineUp?.dispose();
    lineUp = null;
    mode?.dispose();
    mode = null;
    module = null;
  };

  /** Downloads first and takes the old world down last, so a failure costs nothing. */
  const bring = async (id: ChapterId, mine: number) => {
    let loaded: ChapterModule;
    try {
      const load = async () => {
        const world = await options.fetchWorld(id);
        await runtime.prepare(world);
        return world;
      };
      loaded = await (missed.has(id) ? askAgain(load) : load());
      missed.delete(id);
    } catch (error) {
      missed.add(id);
      throw new WorldOffline(String(error));
    }
    if (disposed || mine !== trip) return;
    takeDown();
    runtime.stop();
    await runtime.mount(id, loaded);
    if (disposed || mine !== trip) return;
    module = loaded;
    const host: ModeHost = {
      stage: runtime,
      kit: runtime.kit,
      chapter: loaded,
      layer: modeLayer,
      calm: options.reducedMotion,
      music: () => music,
      audible: () => audible() && !muted,
      pause: () => flow.pause(),
      leave,
      refocus: options.refocus,
      reached
    };
    const created = loaded.createMode ? loaded.createMode(host) : createRunMode(host);
    mode = created;
    const group = await createLineUp(
      runtime,
      runtime.kit,
      character,
      options.reducedMotion,
      chapters[id].kind === 'encounter'
    );
    if (disposed || mine !== trip) {
      group.dispose();
      return;
    }
    lineUp = group;
    runtime.player = {
      step(seconds) {
        created.step(seconds);
        if (state.place === 'arrive' && runtime.introDone && send({ type: 'arrived' })) {
          lineUp?.open();
          showEntry();
        }
        lineUp?.step(seconds);
        if (lineUp?.gone) {
          lineUp.dispose();
          lineUp = null;
        }
      },
      place(seconds) {
        created.place(seconds);
        lineUp?.place(seconds);
      },
      frame() {
        if (!state.paused && audible()) created.frame();
      }
    };
    runtime.rig.entry = 1;
    if (options.reducedMotion()) runtime.skipIntro();
    else runtime.playIntro();
    await runtime.warm();
    if (disposed || mine !== trip) return;
    // The tap that led here already allowed sound: the song starts now.
    openSound();
    const { title } = wordsOf(id);
    options.setTitle(title);
    status.textContent = title;
    send({ type: 'mounted' });
  };

  const travel = async (id: ChapterId) => {
    const { chapter: from, place } = state;
    if (!send({ type: 'go', chapter: id })) return;
    audioCueBus.unlockFromGesture();
    naturalSize();
    trip += 1;
    const mine = trip;
    entry.hide();
    end.hide();
    lineUp?.leave(becomeHero());
    removePoster?.();
    removePoster = null;
    // The film between worlds; if it cannot be shown, the veil closes instead.
    const finished = chapterOrder.filter((world, i) => i < chapterOrder.indexOf(readReached()) || (world === from && place === 'poster'));
    const filmed = runtime.depart(from, id, finished);
    veil.close(wordsOf(id).title, filmed);
    // The old song goes with its world, not with the arrival of the next one:
    // that may take long or never come, and a held chord would sound until then.
    if (filmed) void runtime.outOfSight.then(() => mine === trip && endSound());
    else endSound();
    if (!filmed && !options.reducedMotion()) await wait(VEIL_MS);
    try {
      await bring(id, mine);
      if (disposed || mine !== trip) return;
      veil.open();
      options.refocus();
      if (!document.hidden) runtime.start();
    } catch (error) {
      if (import.meta.env.DEV) console.error('[planet3d]', error);
      if (!disposed && mine === trip && send({ type: 'failed' })) veil.fail();
    }
  };

  // ------------------------------------------------------------------- play
  /** From one of the panels to the game. */
  const wakeGame = () => {
    wakeSound();
    naturalSize();
  };
  const begin = () => {
    if (!mode || !send({ type: 'begin' })) return;
    wakeGame();
    entry.hide();
    runtime.skipIntro();
    lineUp?.leave(becomeHero());
    mode.begin();
    options.refocus();
    // The next world is fetched while this one is played; silently.
    const { next } = chapters[state.chapter];
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (next !== 'poster' && !connection?.saveData) {
      preload = window.setTimeout(() => chapters[next].load().catch(() => undefined), PRELOAD_AFTER_MS);
    }
  };
  const resume = () => {
    if (!send({ type: 'resume' })) return;
    wakeGame();
    panel.hide();
    mode?.setPaused(false);
    options.refocus();
    runtime.start();
  };
  const again = () => {
    if (!send({ type: 'again' })) return;
    wakeGame();
    panel.hide();
    end.hide();
    mode?.setPaused(false);
    mode?.again();
    options.refocus();
    runtime.start();
  };
  /** The chosen one becomes the hero of the stage. While the three stand there nobody sees it. */
  const becomeHero = async () => {
    try {
      while (runtime.hero.id !== character) await runtime.setHero(character);
    } catch (error) {
      if (import.meta.env.DEV) console.error('[planet3d]', error);
    }
  };
  const chooseCharacter = (id: PlayableCharacterId) => {
    if (state.place !== 'entry' || id === character) return;
    character = id;
    entry.choose(id);
    lineUp?.choose(id);
    localPreferenceStore.saveCharacterId(id);
  };
  const nextTo = (steps: number) => {
    const ids = listSelectableCharacters().map(({ id }) => id);
    return ids[(ids.indexOf(character) + steps + ids.length) % ids.length];
  };
  /** The finger goes up: a swipe brings the next one, a tap is for whom it touched. */
  const endTouch = () => {
    if (!touch || !lineUp || state.place !== 'entry') return;
    const { on, dx, dy } = touch;
    lineUp.turn(0);
    if (Math.abs(dx) >= SWIPE) {
      if (Math.abs(dx) > Math.abs(dy)) chooseCharacter(nextTo(dx < 0 ? 1 : -1));
    } else if (Math.abs(dx) + Math.abs(dy) < STILL && on) {
      if (on === character) lineUp.jump();
      else chooseCharacter(on);
    }
  };
  let page: SymbolsPage | null = null;
  const symbols = () => {
    page = openSymbolsPage(() => {
      page = null;
    });
    return page;
  };

  const showPoster = () => {
    runtime.stop();
    music?.quiet();
    poster = new JourneyPoster(
      {
        parent: options.dialog,
        confirmLeave: (go) => confirmExit(undefined, go),
        onTeardown: (remove) => {
          removePoster = remove;
        }
      },
      CHOMPER_POSTER_LINE,
      () => void travel(firstChapter),
      leave
    );
    poster.show();
  };

  /**
   * The question may be asked while the camera comes down. If the entry card
   * came up behind it, whoever stays goes on from there and not from the picture.
   * `from`: the button that asks, where "stay" will be; without it, in the middle.
   */
  const ask = (from?: HTMLElement) => {
    if (document.querySelector('.exit-confirmation')) return;
    if (from) askToLeave(from, leave);
    else confirmExit(undefined, leave);
    const question = document.querySelector<HTMLElement>('.exit-confirmation');
    if (!question) return;
    // The second half of a double tap is no answer, neither yes nor no.
    const arming = armPanel(question, ASKED_FOR);
    arming.show();
    question.addEventListener('close', () => {
      arming.hide();
      if (state.place === 'entry' && !disposed) entry.focus();
    });
  };

  const flow: JourneyFlow = {
    get state() {
      return state;
    },
    get mode() {
      return mode;
    },
    async open(id = readReached()) {
      send({ type: 'jump', chapter: id });
      trip += 1;
      await bring(id, trip);
    },
    get paused() {
      return state.paused;
    },
    get canPause() {
      return state.place === 'play' && (mode?.canPause ?? false);
    },
    get holds() {
      return backFrom(state, flow.canPause) !== 'leave';
    },
    back() {
      const means = backFrom(state, flow.canPause);
      if (means === 'pause') flow.pause();
      else if (means === 'hurry') {
        // A back gesture has no lift. Here it is a tap, down and up at once: left
        // down, it would run the gathering ahead of its song to the very end.
        flow.press();
        flow.release();
      }
      else if (means === 'leave') leave();
      // The poster asks by itself, as its own "Inicio" does.
      else if (poster) poster.askHome();
      else ask();
    },
    get character() {
      return character;
    },
    press(at) {
      if (state.paused) return;
      wakeSound();
      if (state.place === 'entry') touch = { on: !entry.ready ? null : at ? (lineUp?.touched(at.x, at.y) ?? null) : character, dx: 0, dy: 0 };
      else if (state.place === 'arrive') runtime.hurryIntro();
      else if (state.place === 'play' || state.place === 'ending') mode?.press();
    },
    drag(dx, dy) {
      if (!touch) return;
      Object.assign(touch, { dx, dy });
      if (Math.abs(dx) > STILL) lineUp?.turn(dx * 1.4);
    },
    release() {
      endTouch();
      touch = null;
      mode?.release();
    },
    pause() {
      if (!flow.canPause || !send({ type: 'pause' })) return;
      mode?.setPaused(true);
      music?.quiet();
      runtime.stop();
      panel.show();
    },
    resume,
    async jump(id) {
      send({ type: 'jump', chapter: id });
      trip += 1;
      await bring(id, trip);
      veil.open();
    },
    begin,
    chooseCharacter,
    async cast(id) {
      if (state.place === 'entry') chooseCharacter(id);
      character = id;
      if (state.place !== 'entry') await becomeHero();
    },
    get lineUp() {
      return lineUp;
    },
    symbols,
    poster() {
      if (state.place === 'poster') return;
      go({ ...state, place: 'poster', paused: false });
      entry.hide();
      end.hide();
      showPoster();
    },
    dispose() {
      disposed = true;
      mute(false);
      takeDown();
      veil.open();
      layer.replaceChildren();
    }
  };
  return flow;
};
