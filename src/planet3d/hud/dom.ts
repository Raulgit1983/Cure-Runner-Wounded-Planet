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
