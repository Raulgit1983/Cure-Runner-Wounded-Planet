import { PAUSE_BODY, PAUSE_TITLE } from '@/game/content/overlayText';
import { planetText } from '../content/planetText';
import { armPanel } from './arming';
import { button, focusQuietly, make } from './dom';

export interface PausePanel {
  show(): void;
  hide(): void;
}

export const createPausePanel = (
  layer: HTMLElement,
  actions: { resume(): void; again(): void; symbols(): void; leave(): void }
): PausePanel => {
  const panel = make('div', 'planet3d__panel');
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', PAUSE_TITLE);
  const resume = button(planetText.resume, () => actions.resume());
  const choices = make('div', 'planet3d__panel-actions');
  choices.append(
    resume,
    button(planetText.again, () => actions.again(), true),
    button(planetText.symbols, () => actions.symbols(), true),
    button(planetText.leave, () => actions.leave(), true)
  );
  panel.append(
    make('h2', 'planet3d__panel-title', PAUSE_TITLE),
    make('p', 'planet3d__panel-body', PAUSE_BODY),
    choices
  );
  const veil = make('div', 'planet3d__veil');
  veil.hidden = true;
  veil.append(panel);
  layer.append(veil);
  const arming = armPanel(veil);
  return {
    show() {
      veil.hidden = false;
      arming.show();
      focusQuietly(resume);
    },
    hide() {
      veil.hidden = true;
      arming.hide();
    }
  };
};
