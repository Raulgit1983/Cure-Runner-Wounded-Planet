import { planetText } from '../content/planetText';

/**
 * The DOM around the canvas: a modal <dialog>, because only the top layer
 * survives a fullscreened game frame. All teardown hangs from its `close`
 * event, which Escape and the Android back button also fire.
 */
export type ShellPhase = 'loading' | 'intro' | 'playing' | 'unavailable';

export interface PlanetShell {
  readonly dialog: HTMLDialogElement;
  readonly canvas: HTMLCanvasElement;
  readonly stage: HTMLElement;
  /** Empty layer above the canvas; `hud/createPlanetHud.ts` fills it. */
  readonly hud: HTMLElement;
  setPhase(phase: ShellPhase): void;
  /** Puts the keyboard on the game itself, away from any button. */
  focusStage(): void;
  open(): void;
  onClosed(callback: () => void): void;
}

const BODY_CLASS = 'planet3d-open';

const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string) => {
  const node = document.createElement(tag);
  node.className = className;
  return node;
};

export const createShell = (): PlanetShell => {
  const previous = document.activeElement as HTMLElement | null;
  const dialog = element('dialog', 'planet3d');
  dialog.setAttribute('aria-label', planetText.title);
  dialog.dataset.phase = 'loading';

  const stage = element('div', 'planet3d__stage');
  const canvas = element('canvas', 'planet3d__canvas');
  canvas.setAttribute('aria-hidden', 'true');
  stage.tabIndex = -1;
  stage.append(canvas);

  const title = element('h1', 'planet3d__title');
  title.textContent = planetText.title;

  const loader = element('div', 'planet3d__loader');
  loader.setAttribute('role', 'status');
  const ring = element('span', 'planet3d__loader-ring');
  ring.setAttribute('aria-hidden', 'true');
  const loaderCopy = element('p', 'planet3d__loader-copy');
  loaderCopy.textContent = planetText.loader;
  loader.append(ring, loaderCopy);

  const unavailable = element('div', 'planet3d__unavailable');
  unavailable.setAttribute('role', 'alert');
  const unavailableCopy = document.createElement('p');
  const back = element('button', 'editorial-button planet3d__back');
  back.type = 'button';
  back.textContent = planetText.back;
  back.addEventListener('click', () => dialog.close());
  unavailable.append(unavailableCopy, back);

  const hud = element('div', 'planet3d__hud');

  const close = element('button', 'planet3d__close');
  close.type = 'button';
  close.setAttribute('aria-label', planetText.leave);
  const cross = element('span', 'planet3d__cross');
  cross.setAttribute('aria-hidden', 'true');
  close.append(cross);
  close.addEventListener('click', () => dialog.close());

  dialog.append(stage, title, hud, loader, unavailable, close);

  // Keys stay out of Phaser, which listens on the window.
  for (const type of ['keydown', 'keyup'] as const) {
    dialog.addEventListener(type, (event) => event.stopPropagation());
  }
  dialog.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    dialog,
    canvas,
    stage,
    hud,
    setPhase(phase) {
      if (dialog.dataset.phase === phase) return;
      dialog.dataset.phase = phase;
      if (phase === 'unavailable') {
        // Written now, not before, so the alert is announced.
        unavailableCopy.textContent = planetText.unavailable;
        back.focus({ preventScroll: true });
      }
    },
    focusStage() {
      stage.focus({ preventScroll: true });
    },
    open() {
      document.body.append(dialog);
      document.body.classList.add(BODY_CLASS);
      dialog.showModal();
      close.focus({ preventScroll: true });
    },
    onClosed(callback) {
      dialog.addEventListener(
        'close',
        () => {
          callback();
          document.body.classList.remove(BODY_CLASS);
          dialog.remove();
          previous?.focus({ preventScroll: true });
        },
        { once: true }
      );
    }
  };
};
