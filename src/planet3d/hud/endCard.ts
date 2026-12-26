import { FINISH_CONTINUE_BUTTON_LABEL, HOME_BUTTON_LABEL } from '@/game/content/overlayText';
import { planetText } from '../content/planetText';
import { APPEARED, armPanel } from './arming';
import { button, focusQuietly, make } from './dom';

/** Everybody has kept the beat until here: writing an idea wants a real rest before it. */
const RESTED = { ...APPEARED, again: 900 };

/** After a world: one line over the lit picture, then the card. */
export interface EndCard {
  line(text: string): void;
  show(content: { title: string; body: string }): void;
  hide(): void;
}

export const createEndCard = (
  layer: HTMLElement,
  actions: { forward(): void; again(): void; leave(): void; idea(): void }
): EndCard => {
  const node = make('div', 'planet3d__end');
  node.dataset.end = 'off';
  const line = make('p', 'planet3d__line');
  line.setAttribute('role', 'status');
  const title = make('h2', 'planet3d__card-title');
  const body = make('p', 'planet3d__card-body');
  const forward = button(FINISH_CONTINUE_BUTTON_LABEL, () => actions.forward());
  const others = make('div', 'planet3d__end-actions');
  others.append(
    button(planetText.again, () => actions.again(), true),
    button(HOME_BUTTON_LABEL, () => actions.leave(), true)
  );
  const idea = make('button', 'planet3d__idea', planetText.tellIdea);
  idea.type = 'button';
  idea.addEventListener('click', () => actions.idea());
  const card = make('div', 'planet3d__card');
  card.append(title, body, forward, others, idea);
  node.append(line, card);
  layer.append(node);
  const arming = armPanel(card);
  const ideaArming = armPanel(idea, RESTED);
  return {
    line(text) {
      // In sight first: a hidden status is not read aloud.
      node.dataset.end = 'line';
      line.textContent = text;
    },
    show(content) {
      title.textContent = content.title;
      body.textContent = content.body;
      node.dataset.end = 'card';
      arming.show();
      ideaArming.show();
      focusQuietly(forward);
    },
    hide() {
      node.dataset.end = 'off';
      line.textContent = '';
      arming.hide();
      ideaArming.hide();
    }
  };
};
