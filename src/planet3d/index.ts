import './planet3d.css';
import { importWithRecovery } from '@/app/importWithRecovery';
import { getCharacter } from '@/game/content/playableCharacters';
import { localPreferenceStore } from '@/game/services/persistence/localPreferenceStore';
import { prefersReducedMotion } from '@/ui/reducedMotion';
import type { PlanetRuntime } from './runtime';
import type { PlanetSession } from './session';
import { bindInput } from './shell/bindInput';
import { createShell, type PlanetShell } from './shell/createShell';

export interface OpenPlanet3DOptions {
  characterId?: string;
  onClose?: () => void;
}

/** A context that is lost for longer than this is treated as unavailable. */
const CONTEXT_PATIENCE_MS = 6000;

let openShell: PlanetShell | null = null;

const hasWebGl2 = () => typeof WebGL2RenderingContext !== 'undefined';

/**
 * Opens "Vuelta al planeta" over whatever is on screen. three.js and the world
 * are only downloaded here. Resolves when the scene is on screen (or has
 * explained why it cannot be).
 *
 * This file and its stylesheet travel with the page on purpose, so the dialog
 * that explains a failed download never depends on a download itself. Keep it
 * light: it must not import three.js, the runtime or the session directly.
 */
export async function openPlanet3D(options: OpenPlanet3DOptions = {}): Promise<void> {
  if (openShell) return;
  const shell = createShell();
  openShell = shell;
  const cleanup: Array<() => void> = [];
  let closed = false;
  let runtime: PlanetRuntime | null = null;

  shell.onClosed(() => {
    closed = true;
    while (cleanup.length) cleanup.pop()?.();
    openShell = null;
    options.onClose?.();
  });
  shell.open();

  if (!hasWebGl2()) {
    shell.setPhase('unavailable');
    return;
  }

  const character = getCharacter(options.characterId ?? localPreferenceStore.loadCharacterId());
  const start = async (load: () => Promise<PlanetCode>) => {
    let code: PlanetCode;
    try {
      code = await load();
      // Still a download: a drawing that does not arrive can be asked for again.
      await code[0].preloadDrawings(character);
    } catch (error) {
      report(error);
      // Once more by hand; with a connection, that attempt may reload the page
      // if a new version of the game has replaced the files this one asks for.
      if (!closed) shell.offerRetry(() => again(() => importWithRecovery(loadCode)));
      return;
    }
    if (closed) return;
    try {
      const [{ createPlanetRuntime }, { createPlanetSession }] = code;
      const created = await createPlanetRuntime({
        canvas: shell.canvas,
        character,
        reducedMotion: prefersReducedMotion
      });
      if (closed) {
        created.dispose();
        return;
      }
      runtime = created;
      cleanup.push(() => created.dispose());
      const session = createPlanetSession(created, {
        layer: shell.hud,
        reducedMotion: prefersReducedMotion,
        leave: () => shell.dialog.close(),
        resumed: () => shell.focusStage()
      });
      cleanup.push(() => session.dispose());
      cleanup.push(bindInput(shell, session));
      bindLifecycle(shell, created, session, cleanup);
      shell.focusStage();

      if (import.meta.env.DEV) {
        const { attachDebugHandle } = await import('./debugHandle');
        if (closed) return;
        cleanup.push(attachDebugHandle(created, session));
      }
    } catch (error) {
      report(error);
      runtime?.stop();
      if (closed) return;
      shell.setPhase('unavailable');
    }
  };
  const again = (load: () => Promise<PlanetCode>) => {
    shell.setPhase('loading');
    void start(load);
  };
  await start(loadCode);
}

const loadCode = () => Promise.all([import('./runtime'), import('./session')]);
type PlanetCode = Awaited<ReturnType<typeof loadCode>>;

const report = (error: unknown) => {
  if (import.meta.env.DEV) console.error('[planet3d]', error);
};

const bindLifecycle = (
  shell: PlanetShell,
  runtime: PlanetRuntime,
  session: PlanetSession,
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
    if (!lost && !document.hidden && !session.paused) runtime.start();
  };
  const onVisibility = () => {
    // Coming back finds the pause panel, not a run already under way.
    if (document.hidden) {
      session.pause();
      runtime.stop();
    } else resume();
  };
  const showPhase = () => shell.setPhase(runtime.introTitle ? 'intro' : 'playing');
  const onLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    session.pause();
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
  const stopWatchingPhase = runtime.onStep(showPhase);
  cleanup.push(() => {
    observer.disconnect();
    window.clearTimeout(patience);
    document.removeEventListener('visibilitychange', onVisibility);
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.removeEventListener('webglcontextrestored', onRestored);
    stopWatchingPhase();
  });

  // The first draw compiles every shader; it happens behind the loader.
  fit();
  showPhase();
  resume();
};

/** The whole journey; today it is the first world alone. */
export const openJourney3D = openPlanet3D;
