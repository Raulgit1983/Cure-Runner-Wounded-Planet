import type { PlanetShell } from './createShell';

/** What the shell needs of whatever is being played. */
export interface Playable {
  readonly canPause: boolean;
  readonly paused: boolean;
  press(): void;
  release(): void;
  pause(): void;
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

  const down = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    // Keeps focus, selection and the emulated click out of the way.
    event.preventDefault();
    finger = event.pointerId;
    game.press();
  };
  const up = (event: PointerEvent) => {
    if (event.pointerId !== finger) return;
    finger = null;
    game.release();
  };
  const keyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      // While the scene is loading or has given up there is no run to resume:
      // Escape is left to the dialog, which closes.
      const { phase } = dialog.dataset;
      if (!game.canPause || phase === 'loading' || phase === 'unavailable') return;
      // Prevents the dialog's own cancel: Escape pauses, and goes on again.
      event.preventDefault();
      if (event.repeat) return;
      if (game.paused) game.resume();
      else game.pause();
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
    if (!game.canPause || game.paused) return;
    event.preventDefault();
    game.pause();
  };
  const blur = () => game.release();

  stage.addEventListener('pointerdown', down);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  window.addEventListener('blur', blur);
  dialog.addEventListener('keydown', keyDown);
  dialog.addEventListener('keyup', keyUp);
  dialog.addEventListener('cancel', cancel);
  return () => {
    stage.removeEventListener('pointerdown', down);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    window.removeEventListener('blur', blur);
    dialog.removeEventListener('keydown', keyDown);
    dialog.removeEventListener('keyup', keyUp);
    dialog.removeEventListener('cancel', cancel);
  };
};
