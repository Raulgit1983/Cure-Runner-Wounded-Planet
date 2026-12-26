import { getCharacter, type PlayableCharacterId } from '@/game/content/playableCharacters';
import type { ChapterId } from '../contracts';
import { planetText } from '../content/planetText';
import { armPanel } from './arming';
import { button, focusQuietly, make } from './dom';

/**
 * Before a world: its name, one line, who runs, and one button. The three stand
 * in the picture behind; here are Mateo's drawings of them, as real buttons.
 */
export interface EntryCard {
  show(content: EntryContent): void;
  choose(id: PlayableCharacterId): void;
  hide(): void;
  /** The keyboard goes on from the card, if it was somewhere else. */
  focus(): void;
  /** False for a touch that was still hurrying the opening. */
  readonly ready: boolean;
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

/** The drawing without its empty margins, whatever the size of the button. */
const portrait = (id: PlayableCharacterId) => {
  const { poses, artMetrics } = getCharacter(id);
  const { sourceWidth, sourceHeight, portrait: ink } = artMetrics;
  const view = make('span', 'planet3d__portrait');
  const image = make('img', 'planet3d__portrait-art');
  image.src = poses.main.url;
  image.alt = '';
  image.draggable = false;
  const side = Math.max(ink.right - ink.left, ink.bottom - ink.top) * 1.06;
  image.style.width = `${(sourceWidth / side) * 100}%`;
  image.style.left = `${50 - ((ink.left + ink.right) / 2 / side) * 100}%`;
  image.style.top = `${50 - ((ink.top + ink.bottom) / 2 / side) * 100}%`;
  image.width = sourceWidth;
  image.height = sourceHeight;
  view.append(image);
  return view;
};

export const createEntryCard = (
  layer: HTMLElement,
  characters: ReadonlyArray<{ id: PlayableCharacterId; displayName: string }>,
  actions: EntryActions
): EntryCard => {
  const node = make('section', 'planet3d__entry');
  node.hidden = true;
  const card = make('div', 'planet3d__entry-card');
  const title = make('h2', 'planet3d__entry-title');
  const line = make('p', 'planet3d__entry-line');
  /** Who stands in front, written under his feet. */
  const name = make('h3', 'planet3d__entry-name');

  const group = make('div', 'planet3d__cast');
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', planetText.character);
  const options = characters.map(({ id, displayName }) => {
    const option = make('button', 'planet3d__cast-option');
    option.type = 'button';
    option.setAttribute('role', 'radio');
    option.setAttribute('aria-label', displayName);
    option.append(portrait(id));
    option.addEventListener('click', () => actions.character(id));
    group.append(option);
    return { id, option, displayName };
  });
  let current = options[0].id;
  const choose = (chosen: PlayableCharacterId) => {
    current = chosen;
    for (const { id, option, displayName } of options) {
      option.setAttribute('aria-checked', String(id === chosen));
      option.tabIndex = id === chosen ? 0 : -1;
      if (id === chosen) name.textContent = displayName;
    }
  };
  const begin = button('', () => actions.begin());
  // Left and right change him from anywhere on the card, also from its button.
  node.addEventListener('keydown', (event) => {
    const inGroup = group.contains(document.activeElement);
    const sideways = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    const step = sideways ?? (inGroup ? { ArrowDown: 1, ArrowUp: -1 }[event.key] : undefined);
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const at = options.findIndex(({ id }) => id === current);
    const next = options[(at + step + options.length) % options.length];
    actions.character(next.id);
    if (inGroup) next.option.focus({ preventScroll: true });
  });

  const worlds = make('nav', 'planet3d__worlds');
  worlds.setAttribute('aria-label', planetText.worlds);
  card.append(title, line, name, group, begin, worlds);
  node.append(card);
  layer.append(node);
  // While the camera came down every tap hurried it: that finger is still here.
  const arming = armPanel(node);
  const focus = () => {
    if (!node.contains(document.activeElement)) focusQuietly(begin);
  };

  return {
    show(content) {
      title.textContent = content.title;
      line.textContent = content.line;
      begin.textContent = content.begin;
      choose(content.character);
      worlds.hidden = content.worlds.length < 2;
      worlds.replaceChildren(
        ...content.worlds.map(({ id, title: worldName }) => {
          const link = make('button', 'planet3d__world', worldName.replace(/^The /, 'The\u00a0'));
          link.type = 'button';
          if (id === content.current) link.setAttribute('aria-current', 'step');
          link.addEventListener('click', () => id !== content.current && actions.world(id));
          return link;
        })
      );
      node.hidden = false;
      arming.show();
      const here = worlds.querySelector<HTMLElement>('[aria-current]');
      if (here) worlds.scrollLeft = here.offsetLeft + here.offsetWidth / 2 - worlds.offsetLeft - worlds.clientWidth / 2;
      focus();
    },
    choose,
    focus,
    hide() {
      node.hidden = true;
      arming.hide();
    },
    get ready() {
      return arming.ready;
    }
  };
};
