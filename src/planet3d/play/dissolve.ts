import './dissolve.css';

/**
 * A cross-fade between two shots. The picture on screen is copied once onto a
 * plain canvas above the live one, which then fades away. The browser runs the
 * fade by itself, so it stays smooth while the next picture is being built.
 */
export interface Dissolve {
  /** Call it right after drawing, in the same task: a WebGL picture does not last. */
  from(seconds: number): void;
  /** Drops a copy that is still fading. */
  clear(): void;
  dispose(): void;
}

export const createDissolve = (canvas: HTMLCanvasElement): Dissolve => {
  let copy: HTMLCanvasElement | null = null;
  const clear = () => {
    copy?.remove();
    // Frees its memory now, not when the browser gets round to it.
    if (copy) copy.width = copy.height = 0;
    copy = null;
  };
  return {
    from(seconds) {
      clear();
      const pen = document.createElement('canvas');
      pen.width = canvas.width;
      pen.height = canvas.height;
      const context = pen.getContext('2d', { alpha: false });
      if (!context || !canvas.parentElement) return;
      context.drawImage(canvas, 0, 0);
      pen.className = 'planet3d__dissolve';
      pen.setAttribute('aria-hidden', 'true');
      canvas.after(pen);
      copy = pen;
      const fade = pen.animate([{ opacity: 1 }, { opacity: 0 }], { duration: seconds * 1000, easing: 'ease-in-out', fill: 'forwards' });
      fade.onfinish = () => {
        if (copy === pen) clear();
      };
    },
    clear,
    dispose: clear
  };
};

/**
 * While a world is being built no picture can be drawn for a moment. The
 * browser itself keeps the last one moving: a slow, small push towards it.
 */
export const createPushIn = (canvas: HTMLCanvasElement, calm: () => boolean) => {
  let push: Animation | null = null;
  return {
    start() {
      if (calm() || push) return;
      push = canvas.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.07)' }], { duration: 8000, easing: 'ease-out', fill: 'forwards' });
    },
    stop() {
      if (!push) return;
      const { transform } = getComputedStyle(canvas);
      push.cancel();
      push = null;
      canvas.animate([{ transform }, { transform: 'scale(1)' }], { duration: 700, easing: 'ease-in-out' });
    }
  };
};
