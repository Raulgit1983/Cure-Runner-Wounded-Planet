/** Two small helpers for the plain DOM over the picture. */
export const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string) => {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export const button = (label: string, action: () => void, secondary = false) => {
  const node = make('button', `editorial-button${secondary ? ' editorial-button--secondary' : ''}`, label);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
};

/**
 * The keyboard and the screen reader go on from here. A finger needs no ring
 * around it: on a touch screen it comes with the first key.
 */
export const focusQuietly = (target: HTMLElement) => {
  if (window.matchMedia('(pointer: coarse)').matches) {
    target.classList.add('planet3d__quiet');
    const loud = () => {
      target.classList.remove('planet3d__quiet');
      window.removeEventListener('keydown', loud, true);
      target.removeEventListener('blur', loud);
    };
    window.addEventListener('keydown', loud, true);
    target.addEventListener('blur', loud);
  }
  target.focus({ preventScroll: true });
};
