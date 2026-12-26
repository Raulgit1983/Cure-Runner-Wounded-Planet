import type { PlanetShell } from './createShell';

export interface Spot {
  x: number;
  y: number;
}

/** What the shell needs of whatever is being played. */
export interface Playable {
  readonly paused: boolean;
  /** Whether the back gesture means something here, short of leaving. */
  readonly holds: boolean;
  /** Where: -1..1 from left to right and from bottom to top. Keys have no place. */
  press(at?: Spot): void;
  /** How far the finger has gone since, in the same units. */
  drag(dx: number, dy: number): void;
  release(): void;
  back(): void;
  resume(): void;
}

const JUMP_KEYS = new Set(['Space', 'ArrowUp']);

/**
 * Taps, keys and the back gesture. One finger is enough; extra fingers count as
 * new taps, so alternating thumbs works. Returns the function that undoes it.
 */
export const bindInput = (shell: PlanetShell, game: Playable) => {
  const { dialog, stage } = shell;
  let finger: number | null = null;
  const from: Spot = { x: 0, y: 0 };
  const spotOf = (event: PointerEvent): Spot => {
    const { left, top, width, height } = stage.getBoundingClientRect();
    return { x: ((event.clientX - left) / width) * 2 - 1, y: 1 - ((event.clientY - top) / height) * 2 };
  };

  const down = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    // Keeps focus, selection and the emulated click out of the way.
    event.preventDefault();
    finger = event.pointerId;
    Object.assign(from, spotOf(event));
    game.press({ ...from });
  };
  const move = (event: PointerEvent) => {
    if (event.pointerId !== finger) return;
    const { x, y } = spotOf(event);
    game.drag(x - from.x, y - from.y);
  };
  const up = (event: PointerEvent) => {
    if (event.pointerId !== finger) return;
    finger = null;
    game.release();
  };
  /** While the scene is loading or has given up, back is left to the dialog, which closes. */
  const onScreen = () => dialog.dataset.phase === 'intro' || dialog.dataset.phase === 'playing';
  const keyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      if (!onScreen() || !(game.paused || game.holds)) return;
      // Prevents the dialog's own cancel: Escape pauses, and goes on again.
      event.preventDefault();
      if (event.repeat) return;
      if (game.paused) game.resume();
      else game.back();
      return;
    }
    if (!JUMP_KEYS.has(event.code) || game.paused) return;
    const onButton = event.target instanceof HTMLButtonElement;
    if (onButton && event.code === 'Space') return;
    event.preventDefault();
    if (!event.repeat) game.press();
  };
  const keyUp = (event: KeyboardEvent) => {
    if (JUMP_KEYS.has(event.code)) game.release();
  };
  /** Android's back gesture arrives here without a key: first pause, then leave. */
  const cancel = (event: Event) => {
    // One that cannot be held back closes the dialog all the same: see below.
    if (!event.cancelable || !onScreen() || !game.holds) return;
    event.preventDefault();
    game.back();
  };
  /** A second gesture without a touch in between closes the dialog without asking. */
  shell.onBackedOut(() => {
    if (!onScreen() || !game.holds) return false;
    // Once the dialog is up again: what this opens must come over it.
    queueMicrotask(() => game.back());
    return true;
  });
  const blur = () => game.release();

  stage.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  window.addEventListener('blur', blur);
  dialog.addEventListener('keydown', keyDown);
  dialog.addEventListener('keyup', keyUp);
  dialog.addEventListener('cancel', cancel);
  return () => {
    stage.removeEventListener('pointerdown', down);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    window.removeEventListener('blur', blur);
    dialog.removeEventListener('keydown', keyDown);
    dialog.removeEventListener('keyup', keyUp);
    dialog.removeEventListener('cancel', cancel);
    shell.onBackedOut(null);
  };
};
