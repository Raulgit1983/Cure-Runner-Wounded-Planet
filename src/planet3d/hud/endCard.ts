import { FINISH_CONTINUE_BUTTON_LABEL, HOME_BUTTON_LABEL } from '@/game/content/overlayText';
import { PANEL_ARM_MS } from '@/game/systems/overlays/panelArming';
import { planetText } from '../content/planetText';
import { button, make } from './dom';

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
  let shownAt = Number.POSITIVE_INFINITY;
  /** It lands under a thumb that may still be tapping. */
  const armed = (action: () => void) => () => {
    if (performance.now() - shownAt >= PANEL_ARM_MS) action();
  };
  const node = make('div', 'planet3d__end');
  node.dataset.end = 'off';
  const line = make('p', 'planet3d__line');
  line.setAttribute('role', 'status');
  const title = make('h2', 'planet3d__card-title');
  const body = make('p', 'planet3d__card-body');
  const forward = button(FINISH_CONTINUE_BUTTON_LABEL, armed(() => actions.forward()));
  const others = make('div', 'planet3d__end-actions');
  others.append(
    button(planetText.again, armed(() => actions.again()), true),
    button(HOME_BUTTON_LABEL, armed(() => actions.leave()), true)
  );
  const idea = make('button', 'planet3d__idea', planetText.tellIdea);
  idea.type = 'button';
  idea.addEventListener('click', armed(() => actions.idea()));
  const card = make('div', 'planet3d__card');
  card.append(title, body, forward, others, idea);
  node.append(line, card);
  layer.append(node);
  return {
    line(text) {
      line.textContent = text;
      node.dataset.end = 'line';
    },
    show(content) {
      title.textContent = content.title;
      body.textContent = content.body;
      node.dataset.end = 'card';
      shownAt = performance.now();
      forward.focus({ preventScroll: true });
    },
    hide() {
      node.dataset.end = 'off';
      shownAt = Number.POSITIVE_INFINITY;
    }
  };
};
