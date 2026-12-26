import './planet3d.css';
import { importWithRecovery } from '@/app/importWithRecovery';
import { getCharacter } from '@/game/content/playableCharacters';
import { localPreferenceStore } from '@/game/services/persistence/localPreferenceStore';
import { prefersReducedMotion } from '@/ui/reducedMotion';
import { chapters } from './chapters/registry';
import type { ChapterId } from './contracts';
import { planetText } from './content/planetText';
import type { JourneyFlow } from './journey/flow';
import type { Place } from './journey/journeyMachine';
import type { JourneyRuntime } from './runtime';
import { bindInput } from './shell/bindInput';
import { createShell, type PlanetShell } from './shell/createShell';

export interface OpenJourney3DOptions {
  characterId?: string;
  /** Starts at this world instead of the furthest one reached. */
  chapter?: ChapterId;
  onClose?: () => void;
  /**
   * The 2D game, when the 3D one is the main door: called by itself if this
   * device cannot open the journey, and offered as a button if it is slow or
   * did not download. The dialog is already closed by then. `cannot`: it was
   * the device, not a choice, and nobody has been told yet.
   */
  playIn2D?: (cannot: boolean) => void;
}

/** A context that is lost for longer than this is treated as unavailable. */
const CONTEXT_PATIENCE_MS = 6000;

let openShell: PlanetShell | null = null;

const hasWebGl2 = () => typeof WebGL2RenderingContext !== 'undefined';

/** DEV only: `calm(true)` in the debug handle stands in for the system setting. */
let forcedCalm: boolean | null = null;
const reducedMotion = () => forcedCalm ?? prefersReducedMotion();

/**
 * Opens the 3D journey over whatever is on screen. three.js and the worlds are
 * only downloaded here. Resolves when the first world is on screen (or has
 * explained why it cannot be).
 *
 * This file and its stylesheet travel with the page on purpose, so the dialog
 * that explains a failed download never depends on a download itself. Keep it
 * light: it must not import three.js, the runtime or the flow directly.
 */
export async function openJourney3D(options: OpenJourney3DOptions = {}): Promise<void> {
  if (openShell) return;
  // Safari before 15.4: there is nothing to show the journey in.
  if (!document.createElement('dialog').showModal) return options.playIn2D?.(true);
  const shell = createShell();
  openShell = shell;
  const cleanup: Array<() => void> = [];
  let closed = false;
  const playIn2D = options.playIn2D
    ? (cannot = false) => {
        shell.leave();
        options.playIn2D?.(cannot);
      }
    : null;
  /** It cannot be: the 2D game opens by itself, or the dialog says so. */
  const giveUp = () => {
    if (playIn2D) playIn2D(true);
    else shell.setPhase('unavailable');
  };

  shell.onClosed(() => {
    closed = true;
    while (cleanup.length) cleanup.pop()?.();
    openShell = null;
    options.onClose?.();
  });
  shell.open();

  if (!hasWebGl2()) {
    giveUp();
    return;
  }
  if (playIn2D) shell.offerOther(planetText.play2D, () => playIn2D());

  const character = getCharacter(options.characterId ?? localPreferenceStore.loadCharacterId());
  let runtime: JourneyRuntime | null = null;
  let flow: JourneyFlow | null = null;

  const start = async (load: () => Promise<JourneyCode>, byHand: boolean) => {
    const retry = () => {
      // Once more by hand; with a connection, that attempt may reload the page
      // if a new version of the game has replaced the files this one asks for.
      if (closed) return;
      shell.offerRetry(() => {
        shell.setPhase('loading');
        void start(() => importWithRecovery(loadCode), true);
      });
    };
    let code: JourneyCode;
    try {
      code = await load();
    } catch (error) {
      report(error);
      retry();
      return;
    }
    if (closed) return;
    const [{ createJourneyRuntime }, { createJourneyFlow, WorldOffline }] = code;
    try {
      if (!runtime) {
        const created = await createJourneyRuntime({ canvas: shell.canvas, character: character.id, reducedMotion });
        if (closed) {
          created.dispose();
          return;
        }
        runtime = created;
        cleanup.push(() => created.dispose());
      }
      if (!flow) {
        const created = createJourneyFlow({
          runtime,
          dialog: shell.dialog,
          layer: shell.hud,
          character: character.id,
          reducedMotion,
          fetchWorld: (id) => (byHand ? importWithRecovery(chapters[id].load) : chapters[id].load()),
          setTitle: (title) => shell.setTitle(title),
          leave: () => shell.leave(),
          refocus: () => shell.focusStage()
        });
        flow = created;
        cleanup.push(() => created.dispose());
      }
      const { clientWidth, clientHeight } = shell.stage;
      if (clientWidth > 0 && clientHeight > 0) runtime.resize(clientWidth, clientHeight);
      await flow.open(options.chapter);
      if (closed) return;
      cleanup.push(bindInput(shell, flow));
      bindLifecycle(shell, runtime, flow, cleanup);
      shell.focusStage();

      if (import.meta.env.DEV) {
        const { attachDebugHandle } = await import('./debugHandle');
        if (closed) return;
        cleanup.push(attachDebugHandle(runtime, flow, (on) => (forcedCalm = on)));
      }
    } catch (error) {
      if (closed) return;
      report(error);
      runtime?.stop();
      if (error instanceof WorldOffline) retry();
      else giveUp();
    }
  };
  await start(loadCode, false);
}

const loadCode = () => Promise.all([import('./runtime'), import('./journey/flow')]);
type JourneyCode = Awaited<ReturnType<typeof loadCode>>;

const report = (error: unknown) => {
  if (import.meta.env.DEV) console.error('[planet3d]', error);
};

/** Nothing moves under these. */
const STILL: readonly Place[] = ['moving', 'poster', 'failed'];

const bindLifecycle = (
  shell: PlanetShell,
  runtime: JourneyRuntime,
  flow: JourneyFlow,
  cleanup: Array<() => void>
) => {
  const { canvas, stage } = shell;
  let lost = false;
  let patience = 0;

  const fit = () => {
    const { clientWidth, clientHeight } = stage;
    if (clientWidth > 0 && clientHeight > 0) runtime.resize(clientWidth, clientHeight);
  };
  const resume = () => {
    if (!lost && !document.hidden && !flow.paused && !STILL.includes(flow.state.place)) runtime.start();
  };
  const onVisibility = () => {
    // Coming back finds the pause panel, not a run already under way.
    if (document.hidden) {
      flow.pause();
      runtime.stop();
    } else resume();
  };
  const showPhase = () => shell.setPhase(runtime.introTitle ? 'intro' : 'playing');
  const onLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    flow.pause();
    runtime.stop();
    shell.setPhase('loading');
    patience = window.setTimeout(() => shell.setPhase('unavailable'), CONTEXT_PATIENCE_MS);
  };
  const onRestored = () => {
    window.clearTimeout(patience);
    lost = false;
    fit();
    showPhase();
    resume();
  };

  const observer = new ResizeObserver(fit);
  observer.observe(stage);
  document.addEventListener('visibilitychange', onVisibility);
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  // The title goes when the camera has nearly come down.
  const watching = window.setInterval(() => !lost && showPhase(), 120);
  cleanup.push(() => {
    observer.disconnect();
    window.clearTimeout(patience);
    document.removeEventListener('visibilitychange', onVisibility);
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.removeEventListener('webglcontextrestored', onRestored);
    window.clearInterval(watching);
  });

  // The first draw compiles every shader; it happens behind the loader.
  fit();
  showPhase();
  resume();
};
