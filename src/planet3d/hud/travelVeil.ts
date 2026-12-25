import { planetText } from '../content/planetText';
import { button, make } from './dom';

/** Between two worlds: night, the next name, and if it does not arrive, why. */
export interface TravelVeil {
  close(title: string): void;
  open(): void;
  fail(): void;
}

export const createTravelVeil = (layer: HTMLElement, actions: { retry(): void; leave(): void }): TravelVeil => {
  const node = make('div', 'planet3d__travel');
  node.dataset.closed = 'false';
  const title = make('p', 'planet3d__travel-title');
  const status = make('p', 'planet3d__travel-status');
  status.setAttribute('role', 'status');
  const retry = button(planetText.retry, () => actions.retry());
  const buttons = make('div', 'planet3d__end-actions');
  buttons.append(retry, button(planetText.back, () => actions.leave(), true));
  buttons.hidden = true;
  node.append(title, status, buttons);
  layer.append(node);
  return {
    close(name) {
      title.textContent = name;
      status.textContent = planetText.nextWorld;
      buttons.hidden = true;
      node.dataset.closed = 'true';
    },
    open() {
      node.dataset.closed = 'false';
    },
    fail() {
      status.textContent = planetText.worldOffline;
      buttons.hidden = false;
      retry.focus({ preventScroll: true });
    }
  };
};
