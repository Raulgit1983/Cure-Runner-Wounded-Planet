import './travelVeil.css';
import { planetText } from '../content/planetText';
import { button, make } from './dom';

/**
 * Between two worlds: the next name, and if it does not arrive, why. Over the
 * film it is only words; without it, it is the night itself.
 */
export interface TravelVeil {
  close(title: string, filmed?: boolean): void;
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
    close(name, filmed = false) {
      node.dataset.filmed = String(filmed);
      node.dataset.failed = 'false';
      title.textContent = name;
      status.textContent = planetText.nextWorld;
      buttons.hidden = true;
      node.dataset.closed = 'true';
    },
    open() {
      node.dataset.closed = 'false';
    },
    fail() {
      node.dataset.failed = 'true';
      status.textContent = planetText.worldOffline;
      buttons.hidden = false;
      retry.focus({ preventScroll: true });
    }
  };
};
