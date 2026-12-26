import { PAUSE_BODY, PAUSE_TITLE } from '@/game/content/overlayText';
import { planetText } from '../content/planetText';
import { armPanel, ASKED_FOR } from './arming';
import { button, focusQuietly, make } from './dom';

export interface PausePanel {
  show(): void;
  hide(): void;
}

/** A loudspeaker, drawn: two waves when it sounds, a cross when it does not. */
const LOUDSPEAKER =
  '<svg viewBox="0 0 28 24" aria-hidden="true"><path class="body" d="M3 9.2 7.6 8.7 13.2 3.6c.5-.4 1-.2 1 .5l-.2 15.8c0 .7-.6.9-1.1.4L7.5 15.4 3 15z"/>' +
  '<path class="waves" d="M17.8 8.4c1.9 2 1.9 5.2 0 7.3M21.3 5.4c3.5 3.8 3.5 9.5 0 13.3"/><path class="cross" d="m18.2 9 6.2 6.3M24.3 8.9l-6 6.5"/></svg>';

export const createPausePanel = (
  layer: HTMLElement,
  actions: { resume(): void; again(): void; symbols(): void; leave(from: HTMLElement): void; sound(on: boolean): void }
): PausePanel => {
  const panel = make('div', 'planet3d__panel');
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', PAUSE_TITLE);
  const resume = button(planetText.resume, () => actions.resume());
  const leave = button(planetText.leave, () => actions.leave(leave), true);
  const choices = make('div', 'planet3d__panel-actions');
  choices.append(
    resume,
    button(planetText.again, () => actions.again(), true),
    button(planetText.symbols, () => actions.symbols(), true),
    leave
  );
  const sound = make('button', 'planet3d__sound');
  sound.type = 'button';
  sound.setAttribute('aria-label', planetText.sound);
  sound.setAttribute('aria-pressed', 'true');
  sound.innerHTML = LOUDSPEAKER;
  sound.addEventListener('click', () => {
    const on = sound.getAttribute('aria-pressed') !== 'true';
    sound.setAttribute('aria-pressed', String(on));
    actions.sound(on);
  });
  const head = make('div', 'planet3d__panel-head');
  head.append(make('h2', 'planet3d__panel-title', PAUSE_TITLE), sound);
  panel.append(
    head,
    make('p', 'planet3d__panel-body', PAUSE_BODY),
    choices
  );
  const veil = make('div', 'planet3d__veil');
  veil.hidden = true;
  veil.append(panel);
  layer.append(veil);
  const arming = armPanel(veil, ASKED_FOR);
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
