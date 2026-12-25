import type { PlayableCharacterId } from '@/game/content/playableCharacters';
import type { ChapterId } from '../contracts';
import { planetText } from '../content/planetText';
import { button, make } from './dom';

/** Before a world: its name, one line, who runs, and one button. */
export interface EntryCard {
  show(content: EntryContent): void;
  choose(id: PlayableCharacterId): void;
  hide(): void;
}
export interface EntryContent {
  title: string;
  line: string;
  begin: string;
  character: PlayableCharacterId;
  /** Worlds already reached, to go back to; fewer than two are not shown. */
  worlds: ReadonlyArray<{ id: ChapterId; title: string }>;
  current: ChapterId;
}
export interface EntryActions {
  begin(): void;
  character(id: PlayableCharacterId): void;
  world(id: ChapterId): void;
}

export const createEntryCard = (
  layer: HTMLElement,
  characters: ReadonlyArray<{ id: PlayableCharacterId; displayName: string }>,
  actions: EntryActions
): EntryCard => {
  const node = make('section', 'planet3d__entry');
  node.hidden = true;
  const title = make('h2', 'planet3d__entry-title');
  const line = make('p', 'planet3d__entry-line');

  const group = make('div', 'planet3d__cast');
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', planetText.character);
  const options = characters.map(({ id, displayName }) => {
    const option = make('button', 'planet3d__cast-option', displayName);
    option.type = 'button';
    option.setAttribute('role', 'radio');
    option.addEventListener('click', () => actions.character(id));
    group.append(option);
    return { id, option };
  });
  const choose = (chosen: PlayableCharacterId) => {
    for (const { id, option } of options) {
      option.setAttribute('aria-checked', String(id === chosen));
      option.tabIndex = id === chosen ? 0 : -1;
    }
  };
  group.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const at = options.findIndex(({ option }) => option === document.activeElement);
    const next = options[(at + step + options.length) % options.length];
    next.option.focus({ preventScroll: true });
    actions.character(next.id);
  });

  const begin = button('', () => actions.begin());
  begin.classList.add('planet3d__begin');
  const worlds = make('nav', 'planet3d__worlds');
  worlds.setAttribute('aria-label', planetText.worlds);
  node.append(title, line, group, begin, worlds);
  layer.append(node);

  return {
    show(content) {
      title.textContent = content.title;
      line.textContent = content.line;
      begin.textContent = content.begin;
      choose(content.character);
      worlds.hidden = content.worlds.length < 2;
      worlds.replaceChildren(
        ...content.worlds.map(({ id, title: name }) => {
          const link = make('button', 'planet3d__world', name);
          link.type = 'button';
          if (id === content.current) link.setAttribute('aria-current', 'step');
          link.addEventListener('click', () => id !== content.current && actions.world(id));
          return link;
        })
      );
      node.hidden = false;
      begin.focus({ preventScroll: true });
    },
    choose,
    hide() {
      node.hidden = true;
    }
  };
};
