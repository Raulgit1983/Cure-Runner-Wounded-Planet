/**
 * One DOM curtain above the canvas, its text layer and the HUD.
 *
 * Phaser's camera fade darkens the canvas only: the browser-drawn labels of
 * `uiText` stayed sharp over it until the scene died. This covers all of it,
 * and stays closed while the next scene loads, so a transition is one gesture:
 * the leaving scene closes it, the arriving scene opens it from `create()`.
 */
export const CURTAIN_MS = 220;

let curtain: HTMLElement | null = null;
/** Bumped on every call, so a late "open" never undoes a newer "close". */
let turn = 0;

const ensureCurtain = () => {
  if (typeof document === 'undefined') return null;
  if (curtain?.isConnected) return curtain;

  const frame = document.querySelector('.game-frame');
  if (!frame) return null;

  curtain = document.createElement('div');
  curtain.className = 'scene-curtain';
  curtain.setAttribute('aria-hidden', 'true');
  // Only seen if the next world is slow to arrive (see the delay in the CSS).
  curtain.innerHTML =
    '<span class="entry-shell__loader"><span></span><span></span><span></span></span>';
  frame.append(curtain);
  return curtain;
};

/** Fully closed after `CURTAIN_MS`; wait that long before switching scenes. */
export const closeCurtain = () => {
  turn += 1;
  const element = ensureCurtain();
  if (!element) return;
  // Settle the open state first, so the very first close also fades.
  void element.offsetWidth;
  element.dataset.state = 'closed';
};

/** Opens once the arriving scene has had a frame to paint. */
export const openCurtain = () => {
  const mine = (turn += 1);
  if (!curtain) return;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (curtain && mine === turn) curtain.dataset.state = 'open';
    })
  );
};
