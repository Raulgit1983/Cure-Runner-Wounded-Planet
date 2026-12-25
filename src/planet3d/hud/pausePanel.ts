import { PAUSE_BODY, PAUSE_TITLE } from '@/game/content/overlayText';
import { planetText } from '../content/planetText';
import { button, make } from './dom';

export interface PausePanel {
  show(): void;
  hide(): void;
}

export const createPausePanel = (
  layer: HTMLElement,
  actions: { resume(): void; again(): void; leave(): void }
): PausePanel => {
  const panel = make('div', 'planet3d__panel');
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', PAUSE_TITLE);
  const resume = button(planetText.resume, () => actions.resume());
  panel.append(
    make('h2', 'planet3d__panel-title', PAUSE_TITLE),
    make('p', 'planet3d__panel-body', PAUSE_BODY),
    resume,
    button(planetText.again, () => actions.again(), true),
    button(planetText.leave, () => actions.leave(), true)
  );
  const veil = make('div', 'planet3d__veil');
  veil.hidden = true;
  veil.append(panel);
  layer.append(veil);
  return {
    show() {
      veil.hidden = false;
      resume.focus({ preventScroll: true });
    },
    hide() {
      veil.hidden = true;
    }
  };
};
