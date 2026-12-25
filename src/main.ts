import '@/styles/global.css';
import '@/app/welcome.css';

import { importWithRecovery } from '@/app/importWithRecovery';
import { quickHelpContent } from '@/game/content/helpContent';
import { globalWelcomeContent } from '@/game/content/introFlow';
import { audioCueBus } from '@/game/services/audio/audioCueBus';
import { createReactiveAudioLayer } from '@/game/services/audio/reactiveAudioLayer';
import { localProgressStore } from '@/game/services/persistence/localProgressStore';
import { runTelemetryStore } from '@/game/services/telemetry/runTelemetryStore';
import { sessionState } from '@/game/state/sessionState';
import { doorsFor, PRIMARY_DOOR, type Door } from '@/app/primaryDoor';
import { openJourney3D } from '@/planet3d';
import { planetText } from '@/planet3d/content/planetText';
import { createHud } from '@/ui/createHud';

const app = document.querySelector<HTMLDivElement>('#app');

if (!app) {
  throw new Error('App root not found.');
}

const savedProgress = localProgressStore.load();
const isFirstRun = !savedProgress.collectedSparks && !savedProgress.awakeningLevel;
const shouldSurfaceWelcomeHelp = true;
const prefersDesktopFullscreenControl =
  typeof window !== 'undefined' &&
  window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const canOpenFullscreen =
  typeof document !== 'undefined' &&
  document.fullscreenEnabled &&
  typeof document.documentElement.requestFullscreen === 'function' &&
  prefersDesktopFullscreenControl;
const welcomeSupport = isFirstRun
  ? globalWelcomeContent.supportFirstRun
  : globalWelcomeContent.supportReturn;
const welcomeCta = isFirstRun
  ? globalWelcomeContent.ctaFirstRun
  : globalWelcomeContent.ctaReturn;
const doors = doorsFor(PRIMARY_DOOR);

app.innerHTML = `
  <div class="app-shell">
    <section class="game-frame" aria-label="Cure Runner: Wounded Planet play area" data-flow-screen="welcome">
      <header class="hud" id="hud"></header>
      <div class="game-root" id="game-root"></div>
      <div class="entry-shell" id="entry-shell" data-state="idle" data-help="closed"${isFirstRun ? ' data-first-run="true"' : ''}>
        <div class="entry-shell__stage" id="entry-card">
          <div class="entry-flow__title-stage">
            <div class="entry-flow__header">
              <span class="entry-flow__eyebrow">${globalWelcomeContent.eyebrow}</span>
              <h1 class="entry-flow__game-title">${globalWelcomeContent.title}<span class="entry-flow__game-sub">${globalWelcomeContent.subtitle}</span></h1>
            </div>

            <div class="entry-flow__hero">
              <span class="entry-flow__cover-glow" aria-hidden="true"></span>
              <span class="entry-flow__cover-frame">
                <img
                  class="entry-flow__cover"
                  src="${globalWelcomeContent.art.imageUrl}"
                  alt="${globalWelcomeContent.art.alt}"
                  decoding="async"
                />
              </span>
            </div>

            <div class="entry-flow__copy-stack">
              <div class="entry-flow__welcome-card" aria-label="Presentación">
                <p class="entry-flow__lead">${globalWelcomeContent.lead}</p>
                <p class="entry-flow__body">${globalWelcomeContent.body}</p>
                <p class="entry-flow__support">${welcomeSupport}</p>
              </div>
            </div>

            <div class="entry-flow__cta-stage">
              <button class="entry-flow__cta" id="entry-cta" type="button">${welcomeCta}</button>
            </div>
          </div>

          <span class="entry-shell__callout" id="entry-loading" role="status">
            <span class="entry-shell__eyebrow" data-role="entry-eyebrow">${globalWelcomeContent.loading.eyebrow}</span>
            <strong class="entry-shell__title" data-role="entry-title">${globalWelcomeContent.loading.title}</strong>
            <span class="entry-shell__copy" data-role="entry-copy">${globalWelcomeContent.loading.copy}</span>
            <span class="entry-shell__loader" aria-hidden="true">
              <span></span>
              <span></span>
              <span></span>
            </span>
          </span>
        </div>

        ${
          shouldSurfaceWelcomeHelp || canOpenFullscreen
            ? `<div class="entry-shell__quick-actions" aria-label="Acciones rápidas">
                <button class="entry-shell__quick-action" id="entry-gallery" type="button">Los dibujos</button>
                <button class="entry-shell__quick-action" id="entry-symbols" type="button">${planetText.symbols}</button>
                <button class="entry-shell__quick-action" id="entry-other-door" type="button">${doors.quick === '2d' ? planetText.play2D : planetText.open}</button>
                ${
                  shouldSurfaceWelcomeHelp
                    ? `<button class="entry-shell__quick-action" id="entry-help-toggle" type="button">${quickHelpContent.buttonLabel}</button>`
                    : ''
                }
                ${
                  canOpenFullscreen
                    ? '<button class="entry-shell__quick-action entry-shell__quick-action--ghost" id="entry-fullscreen-toggle" type="button">Pantalla completa</button>'
                    : ''
                }
              </div>`
            : ''
        }

        <div class="entry-help" id="entry-help" aria-hidden="true" hidden>
          <div class="entry-help__scrim" aria-hidden="true"></div>
          <div class="entry-help__panel" role="dialog" aria-modal="true" aria-labelledby="entry-help-title">
            <span class="entry-help__eyebrow">Recuerda</span>
            <h2 class="entry-help__title" id="entry-help-title">${quickHelpContent.title}</h2>
            <p class="entry-help__lead">${quickHelpContent.lead}</p>
            ${quickHelpContent.lines
              .map((line) => `<p class="entry-help__line">${line}</p>`)
              .join('')}
            <div class="entry-help__actions">
              <button class="entry-help__action entry-help__action--secondary" id="entry-help-dismiss" type="button">${quickHelpContent.dismiss}</button>
              <button class="entry-help__action" id="entry-help-start" type="button">${quickHelpContent.start}</button>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
`;

sessionState.hydrate(savedProgress);

const hudRoot = document.querySelector<HTMLElement>('#hud');

if (!hudRoot) {
  throw new Error('HUD root not found.');
}

const showDebug =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('debug') === '1';

const logStartDebug = (message: string, details?: Record<string, unknown>) => {
  if (!showDebug) {
    return;
  }

  console.info('[entry-start]', message, details ?? {});
};

const hud = createHud(hudRoot);
const audioLayer = createReactiveAudioLayer();
const gameFrame = document.querySelector<HTMLElement>('.game-frame');
const entryShell = document.querySelector<HTMLElement>('#entry-shell');
// Only the explicit CTA starts the journey. The surrounding card is a plain
// <div>, so tapping the art/copy/empty space does nothing.
const entryButton = document.querySelector<HTMLButtonElement>('#entry-cta');
const entryEyebrow = document.querySelector<HTMLElement>('[data-role="entry-eyebrow"]');
const entryTitle = document.querySelector<HTMLElement>('[data-role="entry-title"]');
const entryCopy = document.querySelector<HTMLElement>('[data-role="entry-copy"]');
const entryHelp = document.querySelector<HTMLElement>('#entry-help');
const entryHelpToggle = document.querySelector<HTMLButtonElement>('#entry-help-toggle');
const entryHelpDismiss = document.querySelector<HTMLButtonElement>('#entry-help-dismiss');
const entryHelpStart = document.querySelector<HTMLButtonElement>('#entry-help-start');
const entryFullscreenToggle = document.querySelector<HTMLButtonElement>('#entry-fullscreen-toggle');
let bootInFlight = false;
/** A touch past the 220 ms fade in global.css, so the cover is gone when it goes. */
const COVER_FADE_MS = 240;
/** Boot may still be fetching ~1.5 MB over mobile data; it reports its own failures. */
const COVER_FALLBACK_MS = 25000;

type FlowScreenState = 'welcome' | 'loading' | 'chapter' | 'playing';

const setFlowScreen = (screen: FlowScreenState) => {
  gameFrame?.setAttribute('data-flow-screen', screen);
};

/**
 * Counts from the first frame that shows the fade: the first Phaser frame can
 * block the page for longer than the whole fade lasts.
 */
const removeCoverAfterFade = () => {
  if (!entryShell?.isConnected) return;

  window.requestAnimationFrame(() => {
    window.setTimeout(() => entryShell.remove(), COVER_FADE_MS);
  });
};

const handleUiScreen = (event: Event) => {
  const screen = (event as CustomEvent<{ screen?: FlowScreenState }>).detail?.screen;

  if (!screen) {
    return;
  }

  setFlowScreen(screen);

  if (screen !== 'welcome') {
    setEntryHelpOpen(false);
    entryShell?.setAttribute('data-state', 'ready');

    removeCoverAfterFade();
  }
};

window.addEventListener('mateo:ui-screen', handleUiScreen as EventListener);
setFlowScreen('welcome');

const setEntryEnabled = (enabled: boolean) => {
  if (!entryButton) {
    return;
  }

  entryButton.disabled = !enabled;
  entryButton.setAttribute('aria-busy', enabled ? 'false' : 'true');
};

const setEntryHelpOpen = (open: boolean) => {
  if (!entryShell || !entryHelp) {
    return;
  }

  entryShell.setAttribute('data-help', open ? 'open' : 'closed');
  entryHelp.hidden = !open;
  entryHelp.setAttribute('aria-hidden', open ? 'false' : 'true');
};

const updateFullscreenButton = () => {
  if (!entryFullscreenToggle || typeof document === 'undefined') {
    return;
  }

  const isActive = Boolean(document.fullscreenElement);
  entryFullscreenToggle.textContent = isActive
    ? 'Salir de pantalla completa'
    : 'Pantalla completa';
};

const bootGame = async (trigger: string) => {
  if (bootInFlight) {
    logStartDebug('ignored: guard active', {
      trigger,
      disabled: entryButton?.disabled ?? null,
      state: entryShell?.getAttribute('data-state') ?? null,
    });
    return false;
  }

  bootInFlight = true;
  logStartDebug('accepted', {
    trigger,
    disabled: entryButton?.disabled ?? null,
    state: entryShell?.getAttribute('data-state') ?? null,
  });
  setEntryEnabled(false);
  audioCueBus.unlockFromGesture();
  setEntryHelpOpen(false);
  setFlowScreen('loading');
  entryShell?.setAttribute('data-state', 'loading');

  if (entryEyebrow) {
    entryEyebrow.textContent = globalWelcomeContent.loading.eyebrow;
  }

  if (entryTitle) {
    entryTitle.textContent = globalWelcomeContent.loading.title;
  }

  if (entryCopy) {
    entryCopy.textContent = globalWelcomeContent.loading.copy;
  }

  await new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });

  const { createGame } = await importWithRecovery(() => import('@/game/createGame'));
  createGame('game-root');
  // Keep the cover up (in its loading state) until the first Phaser screen
  // announces itself via 'mateo:ui-screen' — LevelEntry emits 'chapter'/'loading',
  // Journey emits 'playing', and on a load failure BootScene emits too.
  // handleUiScreen() then fades the cover out. This hides the neutral Boot
  // handoff entirely (cover → level entry, no flash). The long fallback only
  // fires if that event never arrives, so the cover is never stranded.
  window.setTimeout(() => {
    if (entryShell?.isConnected) {
      entryShell.setAttribute('data-state', 'ready');
      removeCoverAfterFade();
    }
  }, COVER_FALLBACK_MS);
  return true;
};

/**
 * Every way in (the cover button and the help dialog) starts here, so a failed
 * download always ends on a readable cover that a tap reloads. A second attempt
 * without reloading would only get the browser's cached import failure back.
 */
const startGame = (trigger: string) => {
  void bootGame(trigger).catch((error: unknown) => {
    logStartDebug('failed', {
      trigger,
      error: error instanceof Error ? error.message : 'unknown',
    });
    setFlowScreen('welcome');
    entryShell?.setAttribute('data-state', 'error');

    if (entryEyebrow) {
      entryEyebrow.textContent = 'Error';
    }

    if (entryTitle) {
      entryTitle.textContent = 'No se abrió.';
    }

    if (entryCopy) {
      entryCopy.textContent = 'Toca para recargar.';
    }

    const reload = () => window.location.reload();
    // An instant failure (no network) must be read before the tap that caused it
    // can count as the answer.
    window.setTimeout(() => {
      entryShell?.addEventListener('click', reload);
      window.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') reload();
      });
    }, 500);
  });
};

/** Both games start from here, whichever button asked. */
const openDoor = (door: Door, trigger: string) => {
  // Once the 2D game is loading, it owns the screen.
  if (bootInFlight) return;
  if (door === '2d') {
    startGame(trigger);
    return;
  }
  // Synchronous on purpose: sound is only allowed inside the tap itself.
  audioCueBus.unlockFromGesture();
  void openJourney3D({
    // As the quick action it says what happened; as the main door it goes on.
    playIn2D: door === doors.main ? () => startGame('3d-fallback') : undefined
  }).catch(() => undefined);
};

const startFromEntry = (event: PointerEvent | KeyboardEvent) => {
  if (entryShell?.getAttribute('data-help') === 'open') {
    return;
  }

  logStartDebug('event', {
    type: event.type,
    target: event.target instanceof HTMLElement ? event.target.id || event.target.className || event.target.tagName : null,
    disabled: entryButton?.disabled ?? null,
    guardActive: bootInFlight,
  });

  if (event instanceof PointerEvent) {
    if (event.button !== 0 || event.isPrimary === false) {
      logStartDebug('ignored: non-primary pointer', {
        type: event.type,
        button: event.button,
        isPrimary: event.isPrimary,
      });
      return;
    }
  }

  if (entryButton?.disabled) {
    logStartDebug('ignored: button disabled', {
      type: event.type,
      state: entryShell?.getAttribute('data-state') ?? null,
    });
    return;
  }

  event.preventDefault();

  openDoor(doors.main, event.type);
};

entryButton?.addEventListener('pointerdown', startFromEntry);
entryButton?.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    startFromEntry(event);
  }
});

entryHelpToggle?.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  event.stopPropagation();
  setEntryHelpOpen(true);
});

entryHelpDismiss?.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  event.stopPropagation();
  setEntryHelpOpen(false);
});

entryHelp?.addEventListener('pointerdown', (event) => {
  event.stopPropagation();
});

entryHelpStart?.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  event.stopPropagation();
  setEntryHelpOpen(false);
  openDoor(doors.main, 'welcome-help');
});

entryFullscreenToggle?.addEventListener('pointerdown', async (event) => {
  event.preventDefault();
  event.stopPropagation();

  if (typeof document === 'undefined' || !document.fullscreenEnabled) {
    return;
  }

  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await (gameFrame ?? document.documentElement).requestFullscreen();
    }
    updateFullscreenButton();
  } catch {
    // Ignore fullscreen failures and leave the welcome flow intact.
  }
});

if (typeof document !== 'undefined') {
  document.addEventListener('fullscreenchange', updateFullscreenButton);
  updateFullscreenButton();
}

if (showDebug) {
  (window as Window & { __MATEO_RUN_TELEMETRY__?: typeof runTelemetryStore }).__MATEO_RUN_TELEMETRY__ =
    runTelemetryStore;
}

let persistTimeout = 0;

sessionState.subscribe((snapshot) => {
  window.clearTimeout(persistTimeout);
  persistTimeout = window.setTimeout(() => {
    localProgressStore.save(snapshot);
  }, 400);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    localProgressStore.save(sessionState.snapshot());
  }
});

window.addEventListener('beforeunload', () => {
  localProgressStore.save(sessionState.snapshot());
  hud.destroy();
  audioLayer.destroy();

  if (typeof document !== 'undefined') {
    document.removeEventListener('fullscreenchange', updateFullscreenButton);
  }
});

document.getElementById('entry-gallery')?.addEventListener('click', async () => {
  const { openOriginalGallery } = await import('@/ui/OriginalGallery');
  openOriginalGallery();
});

document.getElementById('entry-symbols')?.addEventListener('click', () => {
  // Inside the tap: the page is made of sounds.
  audioCueBus.unlockFromGesture();
  importWithRecovery(() => import('@/planet3d/hud/symbolsPage'))
    .then(({ openSymbolsPage }) => openSymbolsPage())
    // Offline: the welcome screen stays as it is, and the next tap asks again.
    .catch(() => undefined);
});

document.getElementById('entry-other-door')?.addEventListener('click', () => openDoor(doors.quick, 'quick-action'));

window.addEventListener('mateo:focus-mode', event => {
  const active = (event as CustomEvent<{ active: boolean }>).detail.active;
  document.getElementById('game-root')?.setAttribute('data-text-focus', String(active));
});

// DEV only: `?scene=planet3d` opens the journey without the welcome screen.
if (import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'planet3d') {
  void import('@/planet3d/debugHandle').then(({ chapterFromAddress }) =>
    openJourney3D({ chapter: chapterFromAddress(window.location.search) })
  );
}
