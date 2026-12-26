import { planetText } from '../content/planetText';
import { armPanel } from '../hud/arming';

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
  /** Empty layer above the canvas; the flow fills it. */
  readonly hud: HTMLElement;
  setPhase(phase: ShellPhase): void;
  /** The files did not arrive: says so and offers to ask for them again. */
  offerRetry(retry: () => void): void;
  /** Another way to play, for slow or impossible starts. Off until given. */
  offerOther(label: string, action: () => void): void;
  setTitle(title: string): void;
  /** Puts the keyboard on the game itself, away from any button. */
  focusStage(): void;
  open(): void;
  /** The way out: whatever closes the dialog on purpose calls this. */
  leave(): void;
  /** Asked when the browser closed the dialog by itself: true to stay. */
  onBackedOut(stay: (() => boolean) | null): void;
  onClosed(callback: () => void): void;
}

/** After this long, waiting is no longer the only thing to do. */
const SLOW_MS = 8000;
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
  let leaving = false;
  let stay: (() => boolean) | null = null;
  const leave = () => {
    leaving = true;
    dialog.close();
  };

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
  const others: HTMLButtonElement[] = [];
  let slow = 0;

  const unavailable = element('div', 'planet3d__unavailable');
  unavailable.setAttribute('role', 'alert');
  const unavailableCopy = document.createElement('p');
  const back = element('button', 'editorial-button planet3d__back');
  back.type = 'button';
  back.textContent = planetText.back;
  back.addEventListener('click', () => leave());
  const again = element('button', 'editorial-button planet3d__retry');
  again.type = 'button';
  again.textContent = planetText.retry;
  again.hidden = true;
  let retry: (() => void) | null = null;
  again.addEventListener('click', () => retry?.());
  unavailable.append(unavailableCopy, again, back);
  // Both can come up under the finger that asked for the journey.
  const arming = armPanel(unavailable);
  const waiting = armPanel(loader);

  const hud = element('div', 'planet3d__hud');

  const close = element('button', 'planet3d__close');
  close.type = 'button';
  close.setAttribute('aria-label', planetText.leave);
  const cross = element('span', 'planet3d__cross');
  cross.setAttribute('aria-hidden', 'true');
  close.append(cross);
  close.addEventListener('click', () => leave());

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
      if (phase !== 'unavailable') arming.hide();
      else {
        arming.show();
        // Written now, not before, so the alert is announced.
        unavailableCopy.textContent = planetText.unavailable;
        again.hidden = true;
        back.classList.remove('editorial-button--secondary');
        back.focus({ preventScroll: true });
      }
    },
    offerRetry(action) {
      retry = action;
      dialog.dataset.phase = 'unavailable';
      arming.show();
      unavailableCopy.textContent = planetText.offline;
      again.hidden = false;
      back.classList.add('editorial-button--secondary');
      again.focus({ preventScroll: true });
    },
    offerOther(label, action) {
      for (const place of [loader, unavailable]) {
        const other = element('button', 'editorial-button editorial-button--secondary planet3d__other');
        other.type = 'button';
        other.textContent = label;
        other.addEventListener('click', action);
        place.append(other);
        others.push(other);
      }
      others[0].hidden = true;
      slow = window.setTimeout(() => {
        others[0].hidden = false;
        waiting.show();
      }, SLOW_MS);
    },
    setTitle(text) {
      title.textContent = text;
    },
    focusStage() {
      stage.focus({ preventScroll: true });
    },
    open() {
      document.body.append(dialog);
      dialog.showModal();
      // Only now: the page is never hidden behind nothing.
      document.body.classList.add(BODY_CLASS);
      close.focus({ preventScroll: true });
    },
    leave,
    onBackedOut(ask) {
      stay = ask;
    },
    onClosed(callback) {
      dialog.addEventListener('close', () => {
        if (!leaving && stay?.()) {
          dialog.showModal();
          stage.focus({ preventScroll: true });
          return;
        }
        window.clearTimeout(slow);
        arming.hide();
        waiting.hide();
        callback();
        document.body.classList.remove(BODY_CLASS);
        dialog.remove();
        previous?.focus({ preventScroll: true });
      });
    }
  };
};
