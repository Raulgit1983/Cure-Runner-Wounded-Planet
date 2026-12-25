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
