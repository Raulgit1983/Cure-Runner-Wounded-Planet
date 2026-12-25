import { CHOMPER_POSTER_LINE } from '@/game/content/chomperText';
import { listSelectableCharacters, type PlayableCharacterId } from '@/game/content/playableCharacters';
import { audioCueBus } from '@/game/services/audio/audioCueBus';
import { getSharedAudioOutput } from '@/game/services/audio/sharedAudioOutput';
import { localPreferenceStore } from '@/game/services/persistence/localPreferenceStore';
import { openCollaborationMessage } from '@/ui/CollaborationMessage';
import { confirmExit } from '@/ui/confirmExit';
import { JourneyPoster } from '@/ui/JourneyPoster';
import { chapterOrder, chapters, firstChapter } from '../chapters/registry';
import type { ChapterId, ChapterMode, ChapterModule, ChapterMusic, ModeHost, ModeMoment } from '../contracts';
import { make } from '../hud/dom';
import { createEndCard } from '../hud/endCard';
import { createEntryCard } from '../hud/entryCard';
import { createPausePanel } from '../hud/pausePanel';
import { createTravelVeil } from '../hud/travelVeil';
import { createRunMode } from '../run/runMode';
import type { JourneyRuntime } from '../runtime';
import { nextState, type JourneyEvent, type JourneyState } from './journeyMachine';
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
  press(): void;
  release(): void;
  pause(): void;
  resume(): void;
  readonly paused: boolean;
  readonly canPause: boolean;
  /** For the debug handle: from anywhere, without the veil. */
  jump(id: ChapterId): Promise<void>;
  begin(): void;
  chooseCharacter(id: PlayableCharacterId): Promise<void>;
  poster(): void;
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

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

export const createJourneyFlow = (options: FlowOptions): JourneyFlow => {
  const { runtime, layer, leave } = options;
  let state: JourneyState = { place: 'moving', chapter: firstChapter, paused: false };
  let mode: ChapterMode | null = null;
  let module: ChapterModule | null = null;
  let music: ChapterMusic | null = null;
  let character = options.character;
  let poster: JourneyPoster | null = null;
  let removePoster: (() => void) | null = null;
  let preload = 0;
  let disposed = false;
  /** Grows with every journey to a world; an older one that arrives is dropped. */
  let trip = 0;

  const modeLayer = make('div', 'planet3d__mode');
  layer.append(modeLayer);
  const status = make('p', 'planet3d__status');
  status.setAttribute('role', 'status');
  layer.append(status);

  const send = (event: JourneyEvent) => {
    const next = nextState(state, event);
    const changed = next !== state;
    state = next;
    return changed;
  };

  // ------------------------------------------------------------------ sound
  const openSound = () => {
    if (music || !module) return;
    const output = getSharedAudioOutput();
    if (output) music = module.music.create(output.context, output.destination);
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

  // ------------------------------------------------------------------ words
  const entry = createEntryCard(layer, listSelectableCharacters(), {
    begin: () => begin(),
    character: (id) => void chooseCharacter(id),
    world: (id) => void travel(id)
  });
  const panel = createPausePanel(layer, { resume: () => resume(), again: () => again(), leave });
  const end = createEndCard(layer, {
    forward() {
      const { next } = chapters[state.chapter];
      if (next !== 'poster') void travel(next);
    },
    again: () => again(),
    leave,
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
    mode?.dispose();
    mode = null;
    module = null;
  };

  /** Downloads first and takes the old world down last, so a failure costs nothing. */
  const bring = async (id: ChapterId, mine: number) => {
    let loaded: ChapterModule;
    try {
      loaded = await options.fetchWorld(id);
      await runtime.prepare(loaded);
    } catch (error) {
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
      audible,
      pause: () => flow.pause(),
      leave,
      refocus: options.refocus,
      reached
    };
    const created = loaded.createMode ? loaded.createMode(host) : createRunMode(host);
    mode = created;
    runtime.player = {
      step(seconds) {
        created.step(seconds);
        if (state.place === 'arrive' && runtime.introDone && send({ type: 'arrived' })) showEntry();
      },
      place: (seconds) => created.place(seconds),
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
    wakeSound();
    trip += 1;
    const mine = trip;
    entry.hide();
    end.hide();
    removePoster?.();
    removePoster = null;
    // The film between worlds; if it cannot be shown, the veil closes instead.
    const finished = chapterOrder.filter((world, i) => i < chapterOrder.indexOf(readReached()) || (world === from && place === 'poster'));
    const filmed = runtime.depart(from, id, finished);
    veil.close(wordsOf(id).title, filmed);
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
  const begin = () => {
    if (!mode || !send({ type: 'begin' })) return;
    wakeSound();
    entry.hide();
    runtime.skipIntro();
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
    wakeSound();
    panel.hide();
    mode?.setPaused(false);
    options.refocus();
    runtime.start();
  };
  const again = () => {
    if (!send({ type: 'again' })) return;
    wakeSound();
    panel.hide();
    end.hide();
    mode?.setPaused(false);
    mode?.again();
    options.refocus();
    runtime.start();
  };
  const chooseCharacter = async (id: PlayableCharacterId) => {
    if (state.place !== 'entry' || id === character) return;
    character = id;
    entry.choose(id);
    localPreferenceStore.saveCharacterId(id);
    try {
      await runtime.setHero(id);
      // Two quick taps: whoever was asked for last is the one who stays.
      if (id !== character) await runtime.setHero(character);
    } catch (error) {
      if (import.meta.env.DEV) console.error('[planet3d]', error);
    }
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
    press() {
      if (state.paused) return;
      wakeSound();
      if (state.place === 'arrive') runtime.hurryIntro();
      else if (state.place === 'play' || state.place === 'ending') mode?.press();
    },
    release() {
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
    poster() {
      if (state.place === 'poster') return;
      state = { ...state, place: 'poster', paused: false };
      entry.hide();
      end.hide();
      showPoster();
    },
    dispose() {
      disposed = true;
      takeDown();
      layer.replaceChildren();
    }
  };
  return flow;
};
